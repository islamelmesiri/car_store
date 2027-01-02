"use client";

import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cloneStore, deepMerge, normalizeStore, optionalReviewCaption } from "./store-data";
import type { StoreData } from "@/types/store";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseKey = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseKey) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Email/password only: no OAuth or magic-link flow returns a session
        // in the URL, so a crafted link must not be able to inject one.
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

function requireSupabase(): SupabaseClient {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
}

export async function fetchStoreFromSupabase(options?: {
  admin?: boolean;
}): Promise<StoreData | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  if (options?.admin) {
    // Admin mode must never fall back to the public copy: that copy excludes
    // every hidden item, and publishing it would delete/unhide real data.
    // No admin session (or an empty response) means "no admin copy" (null);
    // the caller keeps the panel locked / publishing blocked.
    const session = await getAdminSession();
    if (!session?.isAdmin) return null;
    const { data, error } = await supabase.rpc("admin_get_storefront");
    if (error) throw error;
    return data
      ? normalizeStore(deepMerge(cloneStore(), data), { restoreMissingDefaults: false })
      : null;
  }

  const { data, error } = await supabase.rpc("get_storefront");
  if (error) throw error;
  // Remote data is authoritative: a product/category the admin deleted in
  // Supabase must not be resurrected from the bundled defaults.
  return data
    ? normalizeStore(deepMerge(cloneStore(), data), { restoreMissingDefaults: false })
    : null;
}

export async function publishStoreToSupabase(store: StoreData): Promise<void> {
  const supabase = requireSupabase();
  // Publish a sanitized copy: optional review captions stay truly empty in
  // Supabase instead of preserving dot filler from an older draft.
  const payload = cloneStore(store);
  for (const review of payload.reviews || []) {
    review.name = optionalReviewCaption(review.name);
    review.nameAr = optionalReviewCaption(review.nameAr);
    review.product = optionalReviewCaption(review.product);
    review.productAr = optionalReviewCaption(review.productAr);
  }
  const { error } = await supabase.rpc("publish_storefront", { p_store: payload });
  if (error) throw error;
}

export function subscribeToStoreChanges(onStore: (store: StoreData) => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => undefined;

  let timer: number | undefined;
  const refresh = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      fetchStoreFromSupabase()
        .then((store) => {
          if (store) onStore(store);
        })
        .catch(() => undefined);
    }, 500);
  };

  const catalogTables = new Set([
    "categories",
    "car_brands",
    "brand_models",
    "products",
    "product_images",
    "product_fitments",
    "reviews",
    "banners",
    "faqs",
    "store_settings",
  ]);
  const channel = supabase
    .channel("auto-zone-catalog")
    .on("postgres_changes", { event: "*", schema: "public" }, (payload) => {
      // Analytics/order/newsletter writes must not make every open storefront
      // refetch the whole catalog.
      if (catalogTables.has(payload.table)) refresh();
    })
    .subscribe();

  return () => {
    window.clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}

export interface AdminSession {
  user: User;
  isAdmin: boolean;
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  return { user, isAdmin: data?.role === "admin" };
}

export async function signInAdmin(email: string, password: string): Promise<AdminSession> {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const session = await getAdminSession();
  if (!session) throw new Error("No Supabase session was created");
  if (!session.isAdmin) {
    await supabase.auth.signOut();
    throw new Error("This account is not an admin in public.profiles");
  }
  return session;
}

export async function signOutAdmin(): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) await supabase.auth.signOut();
}

async function compressImage(file: File, maxSize = 1600): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("not an image");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const webp = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.88),
    );
    if (webp?.type === "image/webp") return webp;
    const jpeg = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    if (!jpeg) throw new Error("Image compression failed");
    return jpeg;
  } finally {
    bitmap.close();
  }
}

export async function uploadStoreImage(file: File): Promise<string> {
  const supabase = requireSupabase();
  const session = await getAdminSession();
  if (!session?.isAdmin) throw new Error("Admin sign-in is required for image uploads");
  const blob = await compressImage(file);
  const extension = blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${session.user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("product-images").upload(path, blob, {
    cacheControl: "31536000",
    contentType: blob.type,
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from("product-images").getPublicUrl(path);
  return data.publicUrl;
}

export interface SupabaseOrderInput {
  customerName: string;
  phone: string;
  governorate: string;
  address: string;
  notes: string;
  carBrand: string;
  carModel: string;
  carYear: number | null;
  items: Array<{ id: string; qty: number; option: string }>;
}

export interface CreatedSupabaseOrder {
  order_id: string;
  order_number: string;
  status: OrderStatus;
  subtotal: number;
  shipping_fee: number;
  total: number;
  items: Array<{
    product_id: string;
    slug: string;
    name: string;
    nameAr: string;
    option: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  created_at: string;
}

export async function createSupabaseOrder(
  order: SupabaseOrderInput,
): Promise<CreatedSupabaseOrder> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc("place_order", {
    p_customer_name: order.customerName,
    p_phone: order.phone,
    p_governorate: order.governorate,
    p_address: order.address,
    p_notes: order.notes,
    p_car_brand: order.carBrand,
    p_car_model: order.carModel,
    p_car_year: order.carYear,
    p_items: order.items,
  });
  if (error) throw error;
  return data as CreatedSupabaseOrder;
}

export type OrderStatus = "new" | "confirmed" | "shipped" | "delivered" | "cancelled";

export interface SupabaseOrder {
  id: string;
  order_no: string;
  customer_name: string;
  phone: string;
  governorate: string;
  address: string;
  car: string;
  notes: string;
  items: Array<{
    product_id: string | null;
    product_slug: string;
    product_name: string;
    option_name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  subtotal: number;
  shipping_fee: number;
  total: number;
  currency: string;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
}

interface OrderRow extends Omit<SupabaseOrder, "order_no" | "car" | "items" | "currency"> {
  order_number: string;
  car_brand: string;
  car_model: string;
  car_year: number | null;
  order_items: SupabaseOrder["items"] | null;
}

export async function fetchSupabaseOrders(): Promise<SupabaseOrder[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return ((data || []) as OrderRow[]).map((row) => ({
    id: row.id,
    order_no: row.order_number,
    customer_name: row.customer_name,
    phone: row.phone,
    governorate: row.governorate,
    address: row.address,
    car: [row.car_brand, row.car_model, row.car_year].filter(Boolean).join(" "),
    notes: row.notes,
    items: row.order_items || [],
    subtotal: row.subtotal,
    shipping_fee: row.shipping_fee,
    total: row.total,
    currency: "EGP",
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

export async function updateSupabaseOrderStatus(id: string, status: OrderStatus): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc("admin_update_order_status", {
    p_order_id: id,
    p_status: status,
  });
  if (error) throw error;
}

export async function createNewsletterLead(email: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { error } = await supabase.rpc("subscribe_newsletter", {
    p_email: email.trim().toLowerCase(),
  });
  if (error) throw error;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  created_at: string;
}

export async function fetchNewsletterSubscribers(): Promise<NewsletterSubscriber[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("newsletter_subscribers")
    .select("id, email, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return (data || []) as NewsletterSubscriber[];
}
