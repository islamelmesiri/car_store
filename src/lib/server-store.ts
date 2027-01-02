import { cache } from "react";
import type { Metadata } from "next";
import { localized } from "./i18n";
import { absoluteUrl } from "./site-url";
import { assetPath, cloneStore, deepMerge, normalizeStore, visible } from "./store-data";
import type { Brand, Category, Product, StoreData } from "@/types/store";

/**
 * Server-side store snapshot for SEO metadata and real 404s (audit م7).
 *
 * The client provider fetches Supabase in the browser, which crawlers
 * never see — every page used to share one title/description and
 * missing products returned 200. This module reads the same public
 * `get_storefront` RPC over REST on the server (the browser Supabase
 * module is client-only), merges it over the bundled defaults exactly
 * like the client does, and caches the fetch for 5 minutes.
 *
 * Failure policy: any network/config/parse problem falls back to the
 * bundled defaults instead of breaking the build or the page. A slug
 * that exists in neither source is a genuine 404; a slug hidden in
 * the data is treated as missing, matching what the storefront shows.
 */

export interface ServerStore {
  store: StoreData;
  /** Where the snapshot came from — "default" means Supabase was unreachable. */
  source: "supabase" | "default";
}

const REVALIDATE_SECONDS = 300;
const FETCH_TIMEOUT_MS = 4000;

async function fetchRemoteStore(): Promise<StoreData | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();
  if (!url || !key) return null;

  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/get_storefront`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: "{}",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    next: { revalidate: REVALIDATE_SECONDS },
  });
  if (!response.ok) return null;
  const data: unknown = await response.json();
  if (!data || typeof data !== "object") return null;
  return normalizeStore(deepMerge(cloneStore(), data));
}

// Module-level cache: POST RPCs are not fetch-cached by Next, so keep
// the snapshot for 5 minutes per server instance instead of hitting
// Supabase for every product/brand page view.
let cachedSnapshot: { at: number; value: ServerStore } | null = null;
let inFlight: Promise<ServerStore> | null = null;

async function loadServerStore(): Promise<ServerStore> {
  if (cachedSnapshot && Date.now() - cachedSnapshot.at < REVALIDATE_SECONDS * 1000) {
    return cachedSnapshot.value;
  }
  if (!inFlight) {
    inFlight = (async (): Promise<ServerStore> => {
      try {
        const remote = await fetchRemoteStore();
        if (remote) return { store: remote, source: "supabase" };
      } catch {
        // Supabase unreachable — defaults keep metadata/404s working.
      }
      return { store: cloneStore(), source: "default" };
    })()
      .then((value) => {
        // Only cache real snapshots; a default fallback retries next time
        // so recovery is picked up immediately.
        if (value.source === "supabase") cachedSnapshot = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Cached per request and for 5 minutes per server instance. */
export const getServerStore = cache(loadServerStore);

export function findVisibleProduct(store: StoreData, slug: string): Product | undefined {
  return visible(store.products).find((product) => product.slug === slug);
}

export function findVisibleBrand(store: StoreData, slug: string): Brand | undefined {
  return visible(store.brands).find((brand) => brand.slug === slug);
}

export function findVisibleCategory(store: StoreData, slug: string): Category | undefined {
  return visible(store.categories).find((category) => category.slug === slug);
}

const asRecord = (value: unknown) => value as Record<string, unknown>;

function cleanText(value: string, maxLength = 160): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function ogImage(image: string | undefined): string {
  const path = assetPath(image);
  // Admin data-URL uploads cannot be shared as og:image; use the cover.
  if (!path || path.startsWith("data:") || path.startsWith("blob:")) {
    return absoluteUrl("/assets/logo/cover-og.jpg");
  }
  return absoluteUrl(path);
}

interface PageMetaInput {
  title: string;
  description: string;
  path: string;
  image?: string;
  type?: "website" | "article";
}

/** Title/description/canonical/OG/Twitter that all point at this page. */
export function pageMetadata({ title, description, path, image, type = "website" }: PageMetaInput): Metadata {
  const url = absoluteUrl(path);
  const desc = cleanText(description);
  const img = ogImage(image);
  return {
    title,
    description: desc,
    alternates: { canonical: url },
    openGraph: {
      type,
      url,
      siteName: "AUTO ZONE",
      title,
      description: desc,
      images: [{ url: img, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: desc,
      images: [img],
    },
  };
}

export function notFoundMetadata(): Metadata {
  return {
    title: "404 — Page Not Found — AUTO ZONE",
    description: "This page does not exist. Head back to the store.",
    robots: { index: false, follow: false },
  };
}

export function productMetadata(store: StoreData, product: Product): Metadata {
  const name = localized("en", asRecord(product), "name") || product.slug;
  const rawDesc = localized("en", asRecord(product), "desc")
    // Never leak internal catalog notes into search/social snippets.
    .replace(/[^.]*needs client confirmation[^.]*\.?/gi, "")
    .trim();
  const desc = rawDesc || `${name} at AUTO ZONE. Cash on delivery across Egypt.`;
  return pageMetadata({
    title: `${name} — ${store.settings.storeName}`,
    description: desc,
    path: `/products/${product.slug}`,
    image: product.images?.[0],
  });
}

export function brandMetadata(store: StoreData, brand: Brand): Metadata {
  const name = localized("en", asRecord(brand), "name") || brand.slug;
  const count = visible(store.products).filter((product) =>
    (product.fitment?.brands || []).includes(brand.slug),
  ).length;
  const desc =
    localized("en", asRecord(brand), "desc") ||
    `${name} car accessories${count ? ` — ${count} products` : ""} matched to your model and year. Cash on delivery across Egypt.`;
  return pageMetadata({
    title: `${name} Accessories — ${store.settings.storeName}`,
    description: desc,
    path: `/cars/${brand.slug}`,
    image: brand.logo || undefined,
  });
}

export function categoryMetadata(store: StoreData, category: Category): Metadata {
  const name = localized("en", asRecord(category), "name") || category.slug;
  const count = visible(store.products).filter(
    (product) => product.category === category.slug || product.subcategory === category.slug,
  ).length;
  return pageMetadata({
    title: `${name} — ${store.settings.storeName}`,
    description: `${name}${count ? ` — ${count} products` : ""} matched to your car model and year. Cash on delivery across Egypt.`,
    path: `/collections/${category.slug}`,
    image: category.image || undefined,
  });
}
