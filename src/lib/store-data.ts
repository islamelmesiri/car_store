import defaultStoreJson from "@/data/default-store.json";
import type { Fitment, Product, StoreData } from "@/types/store";

export const STORE_KEY = "za_store_v2";
export const STORE_DRAFT_KEY = "za_store_draft";

export const DEFAULT_STORE = defaultStoreJson as unknown as StoreData;

export function cloneStore(store: StoreData = DEFAULT_STORE): StoreData {
  return structuredClone(store);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Same merge behavior as the original store.js: arrays replace, objects merge. */
export function deepMerge<T>(base: T, over: unknown): T {
  if (Array.isArray(over)) return over as T;
  if (isRecord(over)) {
    const out: Record<string, unknown> = { ...(isRecord(base) ? base : {}) };
    for (const key of Object.keys(over)) out[key] = deepMerge(out[key], over[key]);
    return out as T;
  }
  return (over === undefined ? base : over) as T;
}

export function loadStore(): StoreData {
  if (typeof window === "undefined") return cloneStore();
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("preview") === "1") {
      const draft = window.localStorage.getItem(STORE_DRAFT_KEY);
      if (draft) return normalizeStore(deepMerge(cloneStore(), JSON.parse(draft)));
    }
    const saved = window.localStorage.getItem(STORE_KEY);
    if (saved) return normalizeStore(deepMerge(cloneStore(), JSON.parse(saved)));
  } catch {
    // Corrupt local data falls back to the bundled defaults, as before.
  }
  return cloneStore();
}

export function saveStore(store: StoreData) {
  window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

export function saveDraft(store: StoreData) {
  window.localStorage.setItem(STORE_DRAFT_KEY, JSON.stringify(store));
}

export function resetStore() {
  window.localStorage.removeItem(STORE_KEY);
  window.localStorage.removeItem(STORE_DRAFT_KEY);
}

export function exportStoreJSON(store: StoreData): string {
  return JSON.stringify(store, null, 2);
}

export function importStoreJSON(text: string): StoreData {
  const parsed = JSON.parse(text) as Partial<StoreData>;
  if (!parsed || typeof parsed !== "object" || !parsed.settings || !Array.isArray(parsed.products)) {
    throw new Error("invalid store file");
  }
  return normalizeStore(deepMerge(cloneStore(), parsed));
}

/** Compress an admin-uploaded image before storing it as a data URL. */
export function fileToDataURL(file: File, maxSize = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("not an image"));
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      let out = canvas.toDataURL("image/webp", 0.85);
      if (!out.startsWith("data:image/webp")) out = canvas.toDataURL("image/jpeg", 0.85);
      resolve(out);
    };
    img.onerror = reject;
    img.src = url;
  });
}

export function visible<T extends { hidden?: boolean; order?: number }>(items: T[] | undefined): T[] {
  return (items || []).filter((item) => !item.hidden).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function discount(product: Product): number {
  return product.compareAt > product.price
    ? Math.round((1 - product.price / product.compareAt) * 100)
    : 0;
}

export function fitBrands(product: Product): string[] {
  return product.fitment?.brands || ["all"];
}

export function compatible(product: Product, brand: string): boolean {
  return productFitsCar(product, { brand });
}


/** True when the product is explicitly universal (fits every car). */
export function isUniversal(product: Product): boolean {
  return Boolean(product.fitment?.universal) || fitBrands(product).includes("all");
}

/**
 * Single source of truth for car fitment.
 * Universal products fit any car. Otherwise a compatibility entry must match
 * brand, and model/year when the customer selected them. Legacy products
 * without entries fall back to brands/models/year range.
 */
export function productFitsCar(product: Product, car: Fitment): boolean {
  if (!car.brand) return true;
  if (isUniversal(product)) return true;
  const year = car.year ? Number(car.year) : 0;
  const entries = product.fitment?.entries || [];
  if (entries.length) {
    return entries.some(
      (entry) =>
        entry.brand === car.brand &&
        (!car.model || !entry.models?.length || entry.models.includes(car.model)) &&
        (!year || ((entry.yearFrom || 2010) <= year && year <= (entry.yearTo || 2026))),
    );
  }
  const fit = product.fitment;
  const modelOk = !car.model || !(fit?.models || []).length || fit.models.includes(car.model);
  const yearOk = !year || ((fit?.yearFrom || 2010) <= year && year <= (fit?.yearTo || 2026));
  return fitBrands(product).includes(car.brand) && modelOk && yearOk;
}

const TRIAL_IMAGE = /images\.unsplash\.com/;

/**
 * Upgrade trial catalog data in place: products/categories still pointing at
 * generic trial photos, or with the old empty-model fitment, receive the new
 * bundled premium images and model/year compatibility. Anything the admin
 * actually edited (own images, own fitment entries) is preserved. New bundled
 * products missing from the published store are added.
 */
export function normalizeStore(store: StoreData): StoreData {
  const defaults = DEFAULT_STORE;
  const defaultProducts = new Map(defaults.products.map((product) => [product.slug, product]));
  for (const product of store.products || []) {
    const fallback = defaultProducts.get(product.slug);
    if (!fallback) continue;
    if (!product.images?.length || product.images.some((image) => TRIAL_IMAGE.test(image))) {
      product.images = [...fallback.images];
    }
    const fit = product.fitment;
    const legacyFit =
      !fit || (!fit.entries?.length && !fit.universal && !(fit.models || []).length);
    if (legacyFit && fallback.fitment) product.fitment = structuredClone(fallback.fitment);
  }
  const knownSlugs = new Set((store.products || []).map((product) => product.slug));
  for (const fallback of defaults.products) {
    if (!knownSlugs.has(fallback.slug)) store.products.push(structuredClone(fallback));
  }
  const defaultCategories = new Map(defaults.categories.map((category) => [category.slug, category]));
  for (const category of store.categories || []) {
    const fallback = defaultCategories.get(category.slug);
    if (fallback && (!category.image || TRIAL_IMAGE.test(category.image))) {
      category.image = fallback.image;
    }
  }
  const defaultBrands = new Map(defaults.brands.map((brand) => [brand.slug, brand]));
  for (const brand of store.brands || []) {
    const fallback = defaultBrands.get(brand.slug);
    if (fallback && !(brand.models || []).length) brand.models = [...fallback.models];
  }
  if ((store.version || 0) < defaults.version) store.version = defaults.version;
  return store;
}

/** Original data used relative asset paths; Next serves public files from /. */
export function assetPath(src: string | undefined | null): string {
  if (!src) return "";
  if (/^(https?:|data:|blob:|\/)/.test(src)) return src;
  return `/${src.replace(/^\.\//, "")}`;
}

/** Convert old hash links stored in admin data to real Next.js routes. */
export function routePath(link: string | undefined | null): string {
  if (!link) return "/shop";
  if (link.startsWith("#/")) return link.slice(1) || "/";
  if (link === "#") return "/";
  if (link === "index.html") return "/";
  if (link === "admin.html") return "/admin";
  return link;
}

export function slugify(value: string): string {
  return String(value).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Normalize Arabic/English text for forgiving product search. */
export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function productMatchesQuery(product: Product, query: string, extra = ""): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const haystack = normalizeSearch(
    [product.name, product.nameAr, product.slug, product.id, product.category,
     product.descEn, product.descAr, ...(product.options || []),
     ...(product.fitment?.models || []), ...(product.fitment?.brands || []), extra].join(" "),
  );
  return q.split(" ").every((word) => haystack.includes(word));
}
