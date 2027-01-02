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

// Writes are quota-guarded (audit م16): a full localStorage must never
// throw into add-to-cart, checkout, or a successful admin publish.
export function saveStore(store: StoreData) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // The in-memory store still applies for this session.
  }
}

export function saveDraft(store: StoreData) {
  try {
    window.localStorage.setItem(STORE_DRAFT_KEY, JSON.stringify(store));
  } catch {
    // Draft persistence is best-effort.
  }
}

export function resetStore() {
  try {
    window.localStorage.removeItem(STORE_KEY);
    window.localStorage.removeItem(STORE_DRAFT_KEY);
  } catch {
    // Storage unavailable — nothing to reset.
  }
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

/**
 * Review name/product captions are optional. Empty values and dot-only
 * filler saved by older admin versions both mean "show no caption".
 */
export function optionalReviewCaption(value: unknown): string {
  const text = String(value ?? "").trim();
  return /^[.\s·•…-]+$/.test(text) ? "" : text;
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

export interface RelatedProductsResult {
  products: Product[];
  carKnown: boolean;
  car: Fitment;
}

function inferredCar(product: Product): Fitment {
  if (isUniversal(product)) return {};
  const entry = (product.fitment?.entries || []).find((item) => item.brand);
  if (entry) return { brand: entry.brand, model: entry.models?.[0] || "" };
  const brand = fitBrands(product).find((item) => item && item !== "all");
  return brand ? { brand, model: product.fitment?.models?.[0] || "" } : {};
}

/**
 * Hybrid recommendations for the product page.
 * Compatible complementary collections come first, then compatible
 * alternatives. An explicitly selected car is a hard compatibility filter;
 * without one, the opened product's own brand/model is inferred. Category
 * neighbours only fill gaps when no explicit car was selected.
 */
export function relatedProducts(
  product: Product,
  products: Product[],
  selectedCar: Fitment,
  limit = 4,
): RelatedProductsResult {
  const explicitCar = Boolean(selectedCar.brand);
  const car = explicitCar ? selectedCar : inferredCar(product);
  const carKnown = Boolean(car.brand);
  const candidates = products.filter((candidate) => candidate.id !== product.id && !candidate.hidden);
  const eligible = explicitCar
    ? candidates.filter((candidate) => productFitsCar(candidate, selectedCar))
    : candidates;

  const bucket = (candidate: Product) => {
    const fits = carKnown && productFitsCar(candidate, car);
    if (fits && candidate.category !== product.category) return 0;
    if (fits && (candidate.subcategory || "") !== (product.subcategory || "")) return 1;
    if (fits) return 2;
    if ((candidate.subcategory || "") && candidate.subcategory === product.subcategory) return 3;
    if (candidate.category === product.category) return 4;
    return 5;
  };
  const quality = (candidate: Product) =>
    Number(candidate.stock > 0) * 100 +
    Number(Boolean(candidate.bestSeller)) * 20 +
    discount(candidate);

  const ranked = eligible
    .map((candidate) => ({ candidate, bucket: bucket(candidate), quality: quality(candidate) }))
    .sort(
      (a, b) =>
        a.bucket - b.bucket ||
        b.quality - a.quality ||
        (a.candidate.order || 0) - (b.candidate.order || 0) ||
        a.candidate.slug.localeCompare(b.candidate.slug),
    );

  // Collection diversity applies to compatible products. Fallback neighbours
  // then fill in ranked order, so unrelated categories never jump ahead of
  // same-type alternatives merely to look diverse.
  const picked: Product[] = [];
  const usedCategories = new Set<string>();
  for (const item of ranked.filter((entry) => entry.bucket <= 2)) {
    if (picked.length >= limit) break;
    if (usedCategories.has(item.candidate.category)) continue;
    picked.push(item.candidate);
    usedCategories.add(item.candidate.category);
  }
  for (const item of ranked) {
    if (picked.length >= limit) break;
    if (!picked.some((candidate) => candidate.id === item.candidate.id)) picked.push(item.candidate);
  }

  return { products: picked, carKnown, car };
}

const TRIAL_IMAGE = /images\.unsplash\.com/;

/**
 * Old trial model names that are the same car family as a model in the
 * 2026-12-30 keep-list. Used only to migrate existing fitment rows; the
 * original names are preserved in fitment.hiddenEntries for restoration.
 */
const MODEL_ALIASES: Record<string, Record<string, string[]>> = {
  bmw: {
    "320i": ["3 Series (320i / M340i)"],
    M340i: ["3 Series (320i / M340i)"],
    "520i": ["5 Series (520i / 530i)"],
    "530i": ["5 Series (520i / 530i)"],
    "740i": ["7 Series (740i / 760i)"],
    "760i": ["7 Series (740i / 760i)"],
  },
  changan: { CS35: ["CS35 Plus"], CS55: ["CS55 Plus"], CS75: ["CS75 Plus"] },
  chery: { "Arrizo 5": ["Arizo 5"] },
  hyundai: {
    Elantra: ["Elantra AD", "Elantra CN7"],
    Tucson: ["Tucson 2018", "Tucson 2025"],
    Accent: ["Accent RB"],
  },
  jetour: { X90: ["X90 Plus"] },
  kia: {
    Cerato: ["Cerato 2010"],
    Sportage: ["Sportage KX5", "Sportage R", "Sportage NQ4"],
  },
  "mercedes-benz": {
    A200: ["A-Class"],
    C180: ["C-Class"],
    C200: ["C-Class"],
    E200: ["E-Class"],
  },
  mg: { MG5: ["MG 5"], MG6: ["MG 6"], ZS: ["MG ZS"], HS: ["MG HS"], RX5: ["MG RX5"] },
  skoda: { Kodiaq: ["Kodiaq 2023", "Kodiaq 2025"] },
};

type FitEntry = { brand: string; models: string[]; yearFrom: number; yearTo: number };

function mergeFitEntries(entries: FitEntry[]): FitEntry[] {
  const merged: FitEntry[] = [];
  for (const entry of entries) {
    const existing = merged.find(
      (item) =>
        item.brand === entry.brand &&
        item.yearFrom === entry.yearFrom &&
        item.yearTo === entry.yearTo,
    );
    if (existing) {
      existing.models = [...new Set([...existing.models, ...entry.models])];
    } else {
      merged.push({ ...entry, models: [...new Set(entry.models)] });
    }
  }
  return merged;
}

/**
 * Upgrade trial catalog data in place: products/categories still pointing at
 * generic trial photos, or with the old empty-model fitment, receive the new
 * bundled premium images and model/year compatibility. Anything the admin
 * actually edited (own images, own fitment entries) is preserved. New bundled
 * products missing from the published store are added.
 */
export function normalizeStore(
  store: StoreData,
  options?: { restoreMissingDefaults?: boolean },
): StoreData {
  const defaults = DEFAULT_STORE;
  // Local/imported copies may predate bundled catalog additions, so missing
  // defaults are restored for them. Data fetched from Supabase is
  // authoritative: restoring there would resurrect items the admin deleted.
  const restoreMissingDefaults = options?.restoreMissingDefaults !== false;

  // Hero subtitle was shortened in admin; stale local/remote copies of the
  // old bundled wording must not flash before fresh data arrives. Only the
  // exact old strings are upgraded, any other admin wording is preserved.
  const hero = store.hero as unknown as Record<string, unknown> | undefined;
  if (hero) {
    const oldSubtitlesEn = [
      "Accessories engineered for your exact car — shop by brand or collection, cash on delivery anywhere in Egypt.",
      "Accessories engineered for your exact car — anywhere in Egypt.",
    ];
    if (oldSubtitlesEn.includes(String(hero.subtitleEn ?? ""))) {
      hero.subtitleEn = defaults.hero.subtitleEn;
    }
    const oldSubtitleAr =
      "إكسسوارات مصممة على مقاس عربيتك بالظبط — تسوق حسب الماركة أو التصنيف، والدفع عند الاستلام في كل مصر.";
    if (String(hero.subtitleAr ?? "") === oldSubtitleAr) {
      hero.subtitleAr = defaults.hero.subtitleAr;
    }
  }
  const defaultBrands = new Map(defaults.brands.map((brand) => [brand.slug, brand]));

  const needsRealCatalogMigration = (store.version || 0) < 5;

  // One-time keep-list migration for data published before version 4. The
  // Supabase SQL performs the same change in the database; doing it here too
  // means a stale local copy or a not-yet-migrated remote copy cannot leak
  // hidden brands/models into the storefront. Admin-added model names are
  // preserved in hiddenModels instead of being deleted.
  if ((store.version || 0) < 4) {
    for (const brand of store.brands || []) {
      const fallback = defaultBrands.get(brand.slug);
      if (!fallback) continue;
      const preserved = [...(brand.models || []), ...(brand.hiddenModels || [])].filter(
        (model) => !fallback.models.includes(model),
      );
      brand.hidden = fallback.hidden;
      brand.featured = fallback.featured;
      brand.models = [...fallback.models];
      brand.hiddenModels = [...new Set([...(fallback.hiddenModels || []), ...preserved])];
    }
  }

  const defaultProducts = new Map(defaults.products.map((product) => [product.slug, product]));
  for (const product of store.products || []) {
    const fallback = defaultProducts.get(product.slug);
    if (!fallback) continue;
    if (!product.images?.length || product.images.some((image) => TRIAL_IMAGE.test(image))) {
      product.images = [...fallback.images];
    }
    if (product.subcategory === undefined) product.subcategory = fallback.subcategory || "";
    if (needsRealCatalogMigration && !product.id.startsWith("real-")) {
      product.hidden = true;
      product.bestSeller = false;
      product.featured = false;
    }
    const fit = product.fitment;
    const legacyFit =
      !fit || (!fit.entries?.length && !fit.universal && !(fit.models || []).length);
    if (legacyFit && fallback.fitment) product.fitment = structuredClone(fallback.fitment);
  }
  if (restoreMissingDefaults) {
    const knownSlugs = new Set((store.products || []).map((product) => product.slug));
    for (const fallback of defaults.products) {
      if (!knownSlugs.has(fallback.slug)) store.products.push(structuredClone(fallback));
    }
  }
  const defaultCategories = new Map(defaults.categories.map((category) => [category.slug, category]));
  for (const category of store.categories || []) {
    const fallback = defaultCategories.get(category.slug);
    if (!fallback) continue;
    if (!category.image || TRIAL_IMAGE.test(category.image)) category.image = fallback.image;
    if (category.parentSlug === undefined) category.parentSlug = fallback.parentSlug || "";
    if (needsRealCatalogMigration) {
      category.name = fallback.name;
      category.nameAr = fallback.nameAr;
      category.image = fallback.image;
      category.hidden = fallback.hidden;
      category.order = fallback.order;
      category.parentSlug = fallback.parentSlug || "";
    }
  }
  if (restoreMissingDefaults) {
    const knownCategorySlugs = new Set((store.categories || []).map((category) => category.slug));
    for (const fallback of defaults.categories) {
      if (!knownCategorySlugs.has(fallback.slug)) store.categories.push(structuredClone(fallback));
    }
  }
  if (needsRealCatalogMigration) {
    store.settings.homeCollectionsDesktop = 4;
    store.settings.homeCollectionsMobile = 4;
    store.settings.homeFavoritesDesktop = 8;
    store.settings.homeFavoritesMobile = 4;
    store.settings.realCatalogVersion = "2026-12-30";
    for (const brand of store.brands || []) {
      const additions = brand.slug === "byd" ? ["F3"] : brand.slug === "chery" ? ["Tiggo 7 Pro Max"] : [];
      for (const model of additions) {
        if (!brand.models.includes(model)) brand.models.push(model);
        brand.hiddenModels = (brand.hiddenModels || []).filter((item) => item !== model);
      }
    }
  }
  for (const brand of store.brands || []) {
    const fallback = defaultBrands.get(brand.slug);
    if (fallback && !brand.hidden && !(brand.models || []).length) {
      brand.models = [...fallback.models];
    }
    brand.hiddenModels = brand.hiddenModels || [];
  }

  // Customer-facing fitment may only reference visible brands/models.
  // Anything else is moved to hiddenEntries (never dropped), and known old
  // model names gain their keep-list equivalent as a visible entry.
  const visibleBrands = new Map(
    (store.brands || []).filter((brand) => !brand.hidden).map((brand) => [brand.slug, brand]),
  );
  for (const product of store.products || []) {
    const fit = product.fitment;
    if (!fit || fit.universal || (fit.brands || []).includes("all")) {
      if (fit) fit.hiddenEntries = mergeFitEntries(fit.hiddenEntries || []);
      continue;
    }
    const sourceEntries: FitEntry[] = fit.entries?.length
      ? fit.entries
      : (fit.brands || [])
          .filter((brand) => brand !== "all")
          .map((brand) => ({
            brand,
            models: fit.models || [],
            yearFrom: fit.yearFrom || 2015,
            yearTo: fit.yearTo || 2026,
          }));
    const visibleEntries: FitEntry[] = [];
    const hiddenEntries: FitEntry[] = [...(fit.hiddenEntries || [])];
    for (const entry of sourceEntries) {
      const brand = visibleBrands.get(entry.brand);
      const models = entry.models || [];
      if (!brand) {
        hiddenEntries.push({ ...entry, models: [...models] });
        continue;
      }
      const visibleModels: string[] = [];
      const hiddenModels: string[] = [];
      for (const model of models) {
        if (brand.models.includes(model)) {
          visibleModels.push(model);
        } else {
          visibleModels.push(...(MODEL_ALIASES[entry.brand]?.[model] || []));
          hiddenModels.push(model);
        }
      }
      if (!models.length || visibleModels.length) {
        visibleEntries.push({ ...entry, models: [...new Set(visibleModels)] });
      }
      if (hiddenModels.length) {
        hiddenEntries.push({ ...entry, models: hiddenModels });
      }
    }
    fit.entries = mergeFitEntries(visibleEntries);
    fit.hiddenEntries = mergeFitEntries(hiddenEntries);
    fit.brands = [...new Set(fit.entries.map((entry) => entry.brand))];
    fit.models = [...new Set(fit.entries.flatMap((entry) => entry.models))];
    if (fit.entries.length) {
      fit.yearFrom = Math.min(...fit.entries.map((entry) => entry.yearFrom || 2015));
      fit.yearTo = Math.max(...fit.entries.map((entry) => entry.yearTo || 2026));
    }
    // A non-universal product whose every fitment line is temporarily
    // hidden (for example Sahler Skoda Octavia) stays in admin but must not
    // appear in the storefront until a visible fitment line is restored.
    if (sourceEntries.length && !fit.entries.length) product.hidden = true;
  }

  // Normalize old review filler at the data boundary so dots cannot return
  // through local storage, import, preview, or a remote Supabase copy.
  for (const review of store.reviews || []) {
    review.name = optionalReviewCaption(review.name);
    review.nameAr = optionalReviewCaption(review.nameAr);
    review.product = optionalReviewCaption(review.product);
    review.productAr = optionalReviewCaption(review.productAr);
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

/**
 * Egyptian-colloquial search synonyms: shoppers type the word they say
 * (كفر مفتاح، غطا عربية، دواسة) while the catalog may use another one
 * (جراب مفتاح، غطاء سيارة، دواسات). Expansion is deliberately
 * one-directional per typed word — جراب means a key case and must not
 * pull in car covers, while كفر is used for both and expands to both.
 * Matching stays AND across typed words, so a synonym only widens its
 * own word, never the whole query.
 */
const SEARCH_SYNONYMS: Record<string, string[]> = {
  "كفر": ["كفر", "جراب", "غطاء", "غطا"],
  "جراب": ["جراب", "كفر"],
  "جرابات": ["جرابات", "جراب"],
  "غطا": ["غطا", "غطاء", "كفر"],
  "غطاء": ["غطاء", "غطا"],
  "أغطية": ["أغطية", "غطاء"],
  "دواسة": ["دواسة", "دواسات"],
  "دواسات": ["دواسات", "دواسة"],
  "فرشة": ["فرشة", "دواسات", "دواسة"],
  "فرش": ["فرش", "دواسات", "دواسة"],
  "صندوق": ["صندوق", "شنطة"],
  "ريموت": ["ريموت", "مفتاح"],
  "مفتاح": ["مفتاح", "ريموت"],
  "عربية": ["عربية", "سيارة"],
  "سيارة": ["سيارة", "عربية"],
  "تابلوه": ["تابلوه", "طابلوه", "dashboard"],
  "طابلوه": ["طابلوه", "تابلوه", "dashboard"],
  "دركسيون": ["دركسيون", "طارة", "steering"],
  "طارة": ["طارة", "دركسيون", "steering"],
  "شماسة": ["شماسة", "شماسات", "sunshade"],
  "شماسات": ["شماسات", "شماسة", "sunshades"],
  "أرضية": ["أرضية", "floor"],
  "ساهلر": ["ساهلر", "sahler"],
  "تركي": ["تركي", "turkish"],
  "معدني": ["معدني", "metal"],
  "ذكي": ["ذكي", "smart"],
  cover: ["cover"],
  case: ["case", "cover", "جراب"],
  shell: ["shell", "cover", "جراب"],
  mat: ["mat", "mats"],
  mats: ["mats", "mat"],
  trunk: ["trunk", "boot", "شنطة"],
  boot: ["boot", "trunk", "شنطة"],
  key: ["key", "remote", "fob", "مفتاح"],
  remote: ["remote", "key", "fob", "مفتاح"],
  fob: ["fob", "key", "remote", "مفتاح"],
  car: ["car", "عربية", "سيارة"],
  dashboard: ["dashboard", "تابلوه"],
  steering: ["steering", "دركسيون"],
  sunshade: ["sunshade", "sunshades", "شماسة"],
  sunshades: ["sunshades", "sunshade", "شماسات"],
  floor: ["floor", "أرضية"],
  sahler: ["sahler", "ساهلر"],
  turkish: ["turkish", "تركي"],
  metal: ["metal", "معدني"],
  smart: ["smart", "ذكي"],
};

const NORMALIZED_SYNONYMS = new Map<string, string[]>(
  Object.entries(SEARCH_SYNONYMS).map(([word, alternatives]) => [
    normalizeSearch(word),
    [...new Set(alternatives.map(normalizeSearch).filter(Boolean))],
  ]),
);

/** The typed word plus every catalog word that means the same thing. */
export function queryAlternatives(word: string): string[] {
  const normalized = normalizeSearch(word);
  return NORMALIZED_SYNONYMS.get(normalized) || [normalized];
}

function queryHaystack(product: Product, extra: string, includeDescription: boolean): string {
  return normalizeSearch(
    [
      product.name,
      product.nameAr,
      product.slug,
      product.id,
      product.category,
      product.subcategory || "",
      ...(includeDescription ? [product.descEn, product.descAr] : []),
      ...(product.options || []),
      ...(product.fitment?.models || []),
      ...(product.fitment?.brands || []),
      extra,
    ].join(" "),
  );
}

function matchesHaystack(haystack: string, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  return q
    .split(" ")
    .every((word) => queryAlternatives(word).some((alternative) => haystack.includes(alternative)));
}

/**
 * Name/category-level match (no description). Used to rank real name
 * matches above products that only mention the words in their
 * description (audit: reduce the weight of partial description hits).
 */
export function productNameMatchesQuery(product: Product, query: string, extra = ""): boolean {
  return matchesHaystack(queryHaystack(product, extra, false), query);
}

export function productMatchesQuery(product: Product, query: string, extra = ""): boolean {
  return matchesHaystack(queryHaystack(product, extra, true), query);
}
