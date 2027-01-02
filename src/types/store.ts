export type Lang = "ar" | "en";

export interface StoreSettings {
  storeName: string;
  storeNameAr?: string;
  taglineEn: string;
  taglineAr: string;
  logo: string;
  logoIcon: string;
  colors: { bg: string; surface: string; graphite: string; text: string; muted: string; accent: string; [key: string]: string };
  whatsapp: string;
  phone: string;
  email: string;
  addressEn: string;
  addressAr: string;
  hoursEn: string;
  hoursAr: string;
  currency: string;
  freeShippingOver: number;
  shippingFee: number;
  codEnabled: boolean;
  shippingDaysEn: string;
  shippingDaysAr: string;
  social: { facebook?: string; instagram?: string; tiktok?: string; [key: string]: string | undefined };
  announcementEn: string;
  announcementAr: string;
  seoTitleEn: string;
  seoTitleAr: string;
  seoDescEn: string;
  seoDescAr: string;
  homeCollectionsDesktop?: number;
  homeCollectionsMobile?: number;
  homeFavoritesDesktop?: number;
  homeFavoritesMobile?: number;
  [key: string]: unknown;
}

export interface Hero {
  image: string; eyebrowEn: string; eyebrowAr: string; titleEn: string; titleAr: string;
  subtitleEn: string; subtitleAr: string; ctaEn: string; ctaAr: string; cta2En: string; cta2Ar: string;
  [key: string]: string;
}

export interface Banner {
  id: string; image: string; eyebrowEn: string; eyebrowAr: string; titleEn: string; titleAr: string;
  ctaEn: string; ctaAr: string; link: string; hidden: boolean; order: number;
  [key: string]: string | number | boolean;
}

export interface TrustItem {
  icon: string; titleEn: string; titleAr: string; descEn: string; descAr: string;
  [key: string]: string;
}

export interface Brand {
  id: string; name: string; nameAr: string; slug: string; logo: string; featured: boolean;
  hidden: boolean; order: number; models: string[]; hiddenModels?: string[];
  descEn: string; descAr: string;
  [key: string]: unknown;
}

export interface Category {
  id: string; name: string; nameAr: string; slug: string; image: string; hidden: boolean; order: number;
  parentSlug?: string;
  [key: string]: unknown;
}

export interface ProductSpec { kAr: string; vAr: string; kEn: string; vEn: string }

export interface Product {
  id: string; slug: string; name: string; nameAr: string; category: string; subcategory?: string; price: number;
  compareAt: number; stock: number; bestSeller: boolean; featured: boolean; hidden: boolean;
  order: number; images: string[]; options: string[]; descAr: string; descEn: string;
  specs: ProductSpec[];
  fitment: {
    brands: string[]; models: string[]; yearFrom: number; yearTo: number;
    universal?: boolean;
    entries?: { brand: string; models: string[]; yearFrom: number; yearTo: number }[];
    hiddenEntries?: { brand: string; models: string[]; yearFrom: number; yearTo: number }[];
  };
  [key: string]: unknown;
}

export interface Review {
  id: string; name: string; nameAr: string; product: string; productAr: string; image: string;
  hidden: boolean; order: number; [key: string]: unknown;
}

export interface Faq {
  id: string; qEn: string; qAr: string; aEn: string; aAr: string; hidden: boolean; order: number;
  [key: string]: unknown;
}

export interface Policy {
  titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; [key: string]: string;
}

export interface StoreData {
  version: number;
  settings: StoreSettings;
  hero: Hero;
  banners: Banner[];
  homeTexts: Record<string, string>;
  trust: TrustItem[];
  brands: Brand[];
  categories: Category[];
  products: Product[];
  reviews: Review[];
  faqs: Faq[];
  policies: Record<string, Policy>;
}

export type DefaultStore = StoreData;

export interface CartItem { key: string; id: string; qty: number; option: string }
export interface Fitment { brand?: string; model?: string; year?: string }
export interface LocalOrder {
  orderNo: string; name: string; phone: string; gov: string; address: string; car: string;
  notes: string; total: string; summary: string; waLink: string; items: string[]; at: string;
  /** Whether the WhatsApp window actually opened (false = popup blocked). */
  waOpened?: boolean;
  /** Whether the order was registered in Supabase (false = WhatsApp-only fallback). */
  registered?: boolean;
}
