"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  assetPath,
  cloneStore,
  exportStoreJSON,
  fileToDataURL,
  importStoreJSON,
  loadStore,
  optionalReviewCaption,
  resetStore,
  saveDraft,
  saveStore,
  slugify,
} from "@/lib/store-data";
import {
  fetchStoreFromSupabase,
  fetchNewsletterSubscribers,
  fetchSupabaseOrders,
  getAdminSession,
  isSupabaseConfigured,
  publishStoreToSupabase,
  signInAdmin,
  signOutAdmin,
  updateSupabaseOrderStatus,
  uploadStoreImage,
  type OrderStatus,
  type NewsletterSubscriber,
  type SupabaseOrder,
} from "@/lib/supabase";
import { useHydrated, useLocalStorageJSON } from "@/lib/use-local-storage";
import type { LocalOrder, ProductSpec, StoreData } from "@/types/store";
import { AdminAnalyticsTab } from "./admin-analytics";
import { useDocumentTitle, useStore } from "./store-provider";

type EntityKey = "brands" | "categories" | "products" | "reviews" | "faqs" | "banners";
type TabKey =
  | "settings"
  | "hero"
  | "brands"
  | "categories"
  | "products"
  | "reviews"
  | "faqs"
  | "policies"
  | "homeTexts"
  | "orders"
  | "analytics"
  | "newsletter"
  | "backup";
type FitEntry = { brand: string; models: string[]; yearFrom: number; yearTo: number };
type AdminItem = Record<string, unknown> & { id: string; hidden?: boolean; order?: number };
type FieldValue = string | number | boolean;
type FieldType = "text" | "textarea" | "number" | "color" | "checkbox" | "select" | "image" | "images" | "tags";

interface FieldDef {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  placeholder?: string;
  dir?: "ltr" | "rtl";
  rows?: number;
  min?: number;
  max?: number;
  options?: (db: StoreData) => Array<[string, string]>;
  get?: (obj: Record<string, unknown>) => unknown;
}

interface EntityConfig {
  title: string;
  addLabel: string;
  columns: Array<[string, string, string?]>;
  fields: FieldDef[];
  blank: (db: StoreData) => AdminItem;
}

const TABS: Array<[TabKey, string]> = [
  ["settings", "إعدادات المتجر"],
  ["hero", "الهيرو والبنرات"],
  ["brands", "الماركات"],
  ["categories", "التصنيفات"],
  ["products", "المنتجات"],
  ["reviews", "آراء العملاء"],
  ["faqs", "الأسئلة الشائعة"],
  ["policies", "السياسات"],
  ["homeTexts", "نصوص الهوم"],
  ["orders", "الطلبات"],
  ["analytics", "الإحصائيات"],
  ["newsletter", "مشتركو النشرة"],
  ["backup", "نسخ احتياطي والربط"],
];

const ENTITIES: Record<EntityKey, EntityConfig> = {
  brands: {
    title: "ماركات السيارات",
    addLabel: "إضافة ماركة",
    columns: [["logo", "اللوجو", "img"], ["name", "الماركة"], ["featured", "في الهوم", "bool"], ["hidden", "الحالة", "state"]],
    fields: [
      { key: "name", label: "اسم الماركة (إنجليزي)", required: true, dir: "ltr" },
      { key: "nameAr", label: "اسم الماركة (عربي)" },
      { key: "slug", label: "رابط الصفحة (slug)", dir: "ltr" },
      { key: "logo", label: "لوجو الماركة", type: "image" },
      { key: "models", label: "الموديلات الظاهرة (افصل بفاصلة)", type: "tags" },
      { key: "hiddenModels", label: "موديلات مخفية مؤقتًا (افصل بفاصلة)", type: "tags" },
      { key: "descAr", label: "وصف صفحة الماركة (عربي)", type: "textarea", rows: 2 },
      { key: "descEn", label: "وصف صفحة الماركة (إنجليزي)", type: "textarea", rows: 2 },
      { key: "featured", label: "مميزة (أولوية في السلايدر)", type: "checkbox" },
      { key: "hidden", label: "إخفاء من المتجر", type: "checkbox" },
    ],
    blank: () => ({ id: "", name: "", nameAr: "", slug: "", logo: "", models: [], hiddenModels: [], descAr: "", descEn: "", featured: false, hidden: false }),
  },
  categories: {
    title: "التصنيفات",
    addLabel: "إضافة تصنيف",
    columns: [["image", "الصورة", "img"], ["nameAr", "التصنيف"], ["name", "English"], ["parentSlug", "داخل تصنيف"], ["hidden", "الحالة", "state"]],
    fields: [
      { key: "nameAr", label: "اسم التصنيف (عربي)", required: true },
      { key: "name", label: "اسم التصنيف (إنجليزي)", required: true, dir: "ltr" },
      { key: "slug", label: "رابط الصفحة (slug)", dir: "ltr" },
      { key: "image", label: "صورة التصنيف", type: "image" },
      {
        key: "parentSlug",
        label: "داخل Collection رئيسية (فاضي = رئيسية)",
        type: "select",
        options: (db) => [
          ["", "Collection رئيسية"],
          ...db.categories
            .filter((category) => !category.parentSlug)
            .map((category) => [category.slug, `${category.nameAr} — ${category.name}`] as [string, string]),
        ],
      },
      { key: "hidden", label: "إخفاء من المتجر", type: "checkbox" },
    ],
    blank: () => ({ id: "", name: "", nameAr: "", slug: "", image: "", parentSlug: "", hidden: false }),
  },
  products: {
    title: "المنتجات",
    addLabel: "إضافة منتج",
    columns: [["images", "الصورة", "img0"], ["nameAr", "المنتج"], ["price", "السعر", "money"], ["stock", "مخزون"], ["hidden", "الحالة", "state"]],
    fields: [
      { key: "nameAr", label: "اسم المنتج (عربي)", required: true },
      { key: "name", label: "اسم المنتج (إنجليزي)", required: true, dir: "ltr" },
      { key: "slug", label: "رابط الصفحة (slug)", dir: "ltr" },
      {
        key: "category",
        label: "التصنيف",
        type: "select",
        options: (db) =>
          db.categories
            .filter((category) => !category.parentSlug)
            .map((category) => [category.slug, `${category.nameAr} — ${category.name}`]),
      },
      {
        key: "subcategory",
        label: "التصنيف الفرعي (للدواسات الأرضية)",
        type: "select",
        options: (db) => [
          ["", "بدون تصنيف فرعي"],
          ...db.categories
            .filter((category) => Boolean(category.parentSlug))
            .map((category) => [category.slug, `${category.nameAr} — ${category.name}`] as [string, string]),
        ],
      },
      { key: "price", label: "السعر (جنيه)", type: "number", required: true },
      { key: "compareAt", label: "السعر قبل الخصم (0 = بدون خصم)", type: "number" },
      { key: "stock", label: "المخزون", type: "number" },
      { key: "images", label: "صور المنتج", type: "images" },
      { key: "options", label: "خيارات (افصل بفاصلة)", type: "tags" },
      { key: "descAr", label: "الوصف (عربي)", type: "textarea" },
      { key: "descEn", label: "الوصف (إنجليزي)", type: "textarea" },
      { key: "bestSeller", label: "Best Seller (يظهر في الهوم)", type: "checkbox" },
      { key: "hidden", label: "إخفاء من المتجر", type: "checkbox" },
    ],
    blank: (db) => ({
      id: "", name: "", nameAr: "", slug: "", category: db.categories.find((category) => !category.parentSlug)?.slug || "", subcategory: "", price: 0,
      compareAt: 0, stock: 10, images: [], options: [], descAr: "", descEn: "", bestSeller: false,
      featured: false, hidden: false,
      fitment: { brands: ["all"], models: [], yearFrom: 2015, yearTo: 2026, universal: true, entries: [], hiddenEntries: [] }, specs: [],
    }),
  },
  reviews: {
    title: "آراء العملاء",
    addLabel: "إضافة رأي عميل",
    columns: [["image", "السكرين شوت", "img"], ["nameAr", "العميل"], ["productAr", "المنتج/الخدمة"], ["hidden", "الحالة", "state"]],
    fields: [
      { key: "image", label: "صورة سكرين شوت الرأي", type: "image" },
      {
        key: "nameAr",
        label: "اسم العميل بالعربي (اختياري — سيبه فاضي تمامًا للإخفاء)",
        placeholder: "اختياري، ممكن تسيبه فاضي",
      },
      {
        key: "name",
        label: "اسم العميل بالإنجليزي (اختياري — سيبه فاضي تمامًا للإخفاء)",
        placeholder: "Optional — leave empty to hide",
        dir: "ltr",
      },
      {
        key: "productAr",
        label: "المنتج أو الخدمة بالعربي (اختياري — سيبه فاضي تمامًا للإخفاء)",
        placeholder: "اختياري، ممكن تسيبه فاضي",
      },
      {
        key: "product",
        label: "المنتج أو الخدمة بالإنجليزي (اختياري — سيبه فاضي تمامًا للإخفاء)",
        placeholder: "Optional — leave empty to hide",
        dir: "ltr",
      },
      { key: "hidden", label: "إخفاء من المتجر", type: "checkbox" },
    ],
    blank: () => ({ id: "", name: "", nameAr: "", product: "", productAr: "", image: "", hidden: false }),
  },
  faqs: {
    title: "الأسئلة الشائعة",
    addLabel: "إضافة سؤال",
    columns: [["qAr", "السؤال"], ["hidden", "الحالة", "state"]],
    fields: [
      { key: "qAr", label: "السؤال (عربي)", required: true },
      { key: "aAr", label: "الإجابة (عربي)", type: "textarea", required: true },
      { key: "qEn", label: "السؤال (إنجليزي)", dir: "ltr" },
      { key: "aEn", label: "الإجابة (إنجليزي)", type: "textarea" },
      { key: "hidden", label: "إخفاء من المتجر", type: "checkbox" },
    ],
    blank: () => ({ id: "", qAr: "", aAr: "", qEn: "", aEn: "", hidden: false }),
  },
  banners: {
    title: "بنرات الهوم",
    addLabel: "إضافة بانر",
    columns: [["image", "الصورة", "img"], ["titleAr", "العنوان"], ["hidden", "الحالة", "state"]],
    fields: [
      { key: "titleAr", label: "العنوان (عربي، اختياري، سيبه فاضي للإخفاء)", required: true },
      { key: "titleEn", label: "العنوان (إنجليزي، اختياري، سيبه فاضي للإخفاء)", dir: "ltr" },
      { key: "eyebrowAr", label: "نص صغير فوق العنوان (عربي)" },
      { key: "eyebrowEn", label: "نص صغير فوق العنوان (إنجليزي)", dir: "ltr" },
      { key: "ctaAr", label: "نص الزرار (عربي)" },
      { key: "ctaEn", label: "نص الزرار (إنجليزي)", dir: "ltr" },
      { key: "link", label: "رابط الزرار (مثال: /offers أو whatsapp)", dir: "ltr" },
      { key: "image", label: "صورة البانر", type: "image" },
      { key: "hidden", label: "إخفاء من المتجر", type: "checkbox" },
    ],
    blank: () => ({
      id: "", titleAr: "", titleEn: "", eyebrowAr: "", eyebrowEn: "", ctaAr: "", ctaEn: "",
      link: "/shop", image: "", hidden: false,
    }),
  },
};

const SETTINGS_FIELDS: FieldDef[] = [
  { key: "storeName", label: "اسم المتجر", required: true, dir: "ltr" },
  { key: "taglineAr", label: "الشعار النصي (عربي)" },
  { key: "taglineEn", label: "الشعار النصي (إنجليزي)", dir: "ltr" },
  { key: "logo", label: "لوجو المتجر (الهيدر والفوتر)", type: "image" },
  { key: "logoIcon", label: "أيقونة اللوجو", type: "image" },
  { key: "whatsapp", label: "رقم واتساب الطلبات (بكود الدولة بدون +)", required: true, dir: "ltr" },
  { key: "phone", label: "رقم الهاتف (اختياري، سيبه فاضي للإخفاء)", dir: "ltr" },
  { key: "email", label: "الإيميل (اختياري، سيبه فاضي للإخفاء)", dir: "ltr" },
  { key: "addressAr", label: "العنوان (عربي، اختياري، سيبه فاضي للإخفاء)" },
  { key: "addressEn", label: "العنوان (إنجليزي، اختياري، سيبه فاضي للإخفاء)", dir: "ltr" },
  { key: "hoursAr", label: "مواعيد العمل (عربي، اختياري، سيبه فاضي للإخفاء)" },
  { key: "hoursEn", label: "مواعيد العمل (إنجليزي، اختياري، سيبه فاضي للإخفاء)", dir: "ltr" },
  { key: "announcementAr", label: "شريط الإعلان العلوي (عربي)" },
  { key: "announcementEn", label: "شريط الإعلان العلوي (إنجليزي)", dir: "ltr" },
  { key: "homeCollectionsDesktop", label: "عدد كروت Shop by collection على الكمبيوتر (1-24)", type: "number", required: true, min: 1, max: 24, get: (obj) => obj.homeCollectionsDesktop ?? 6 },
  { key: "homeCollectionsMobile", label: "عدد كروت Shop by collection على الموبايل (1-24)", type: "number", required: true, min: 1, max: 24, get: (obj) => obj.homeCollectionsMobile ?? 6 },
  { key: "homeFavoritesDesktop", label: "عدد كروت Driver favorites على الكمبيوتر (1-24)", type: "number", required: true, min: 1, max: 24, get: (obj) => obj.homeFavoritesDesktop ?? 8 },
  { key: "homeFavoritesMobile", label: "عدد كروت Driver favorites على الموبايل (1-24)", type: "number", required: true, min: 1, max: 24, get: (obj) => obj.homeFavoritesMobile ?? 8 },
  { key: "freeShippingOver", label: "الشحن المجاني فوق (جنيه)", type: "number", min: 0 },
  { key: "shippingFee", label: "رسوم الشحن (جنيه)", type: "number", min: 0 },
  { key: "shippingDaysAr", label: "مدة الشحن (عربي، اختياري، سيبه فاضي للإخفاء)" },
  { key: "shippingDaysEn", label: "مدة الشحن (إنجليزي، اختياري، سيبه فاضي للإخفاء)", dir: "ltr" },
  { key: "codEnabled", label: "الدفع عند الاستلام مفعّل", type: "checkbox" },
  {
    key: "facebook", label: "رابط Facebook", dir: "ltr",
    get: (obj) => (obj.social as Record<string, unknown> | undefined)?.facebook,
  },
  {
    key: "instagram", label: "رابط Instagram", dir: "ltr",
    get: (obj) => (obj.social as Record<string, unknown> | undefined)?.instagram,
  },
  {
    key: "tiktok", label: "رابط TikTok", dir: "ltr",
    get: (obj) => (obj.social as Record<string, unknown> | undefined)?.tiktok,
  },
  { key: "seoTitleAr", label: "عنوان SEO (عربي)" },
  { key: "seoTitleEn", label: "عنوان SEO (إنجليزي)", dir: "ltr" },
  { key: "seoDescAr", label: "وصف SEO (عربي)", type: "textarea", rows: 2 },
  { key: "seoDescEn", label: "وصف SEO (إنجليزي)", type: "textarea", rows: 2 },
  {
    key: "colorBg", label: "لون الخلفية", type: "color",
    get: (obj) => (obj.colors as Record<string, unknown> | undefined)?.bg,
  },
  {
    key: "colorSurface", label: "لون الكروت", type: "color",
    get: (obj) => (obj.colors as Record<string, unknown> | undefined)?.surface,
  },
  {
    key: "colorText", label: "لون النص", type: "color",
    get: (obj) => (obj.colors as Record<string, unknown> | undefined)?.text,
  },
  {
    key: "colorAccent", label: "اللون الأساسي (أزرار)", type: "color",
    get: (obj) => (obj.colors as Record<string, unknown> | undefined)?.accent,
  },
];

const HERO_FIELDS: FieldDef[] = [
  { key: "image", label: "صورة الهيرو الرئيسية", type: "image" },
  { key: "titleAr", label: "العنوان الرئيسي (عربي)", required: true },
  { key: "titleEn", label: "العنوان الرئيسي (إنجليزي)", dir: "ltr" },
  { key: "eyebrowAr", label: "نص صغير فوق العنوان (عربي)" },
  { key: "eyebrowEn", label: "نص صغير فوق العنوان (إنجليزي)", dir: "ltr" },
  { key: "subtitleAr", label: "الوصف (عربي)", type: "textarea", rows: 2 },
  { key: "subtitleEn", label: "الوصف (إنجليزي)", type: "textarea", rows: 2 },
  { key: "ctaAr", label: "زرار رئيسي (عربي)" },
  { key: "ctaEn", label: "زرار رئيسي (إنجليزي)", dir: "ltr" },
  { key: "cta2Ar", label: "زرار ثانوي (عربي)" },
  { key: "cta2En", label: "زرار ثانوي (إنجليزي)", dir: "ltr" },
];

async function hashPin(pin: string): Promise<string> {
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`az-admin:${pin}`));
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function displayValue(field: FieldDef, value: unknown): FieldValue {
  if (field.type === "checkbox") return Boolean(value);
  if (field.type === "tags") return Array.isArray(value) ? value.join(", ") : String(value ?? "");
  if (field.type === "images") return Array.isArray(value) ? value.join("\n") : String(value ?? "");
  if (field.type === "number") return typeof value === "number" ? value : Number(value || 0);
  return value == null ? "" : String(value);
}

function convertedValue(field: FieldDef, value: FieldValue): unknown {
  if (field.type === "checkbox") return Boolean(value);
  if (field.type === "number") return Number(value) || 0;
  if (field.type === "images") return String(value).split("\n").map((item) => item.trim()).filter(Boolean);
  if (field.type === "tags") return String(value).split(",").map((item) => item.trim()).filter(Boolean);
  return String(value).trim();
}

function AdminField({
  db,
  field,
  onChange,
  showToast,
  value,
}: {
  db: StoreData;
  field: FieldDef;
  onChange: (value: FieldValue) => void;
  showToast: (message: string, error?: boolean) => void;
  value: FieldValue;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const checkboxId = useId();
  const label = `${field.label}${field.required ? " *" : ""}`;

  const uploadOne = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      onChange(isSupabaseConfigured ? await uploadStoreImage(file) : await fileToDataURL(file));
      setImageFailed(false);
      showToast("اترفعت الصورة ✓ متنساش تحفظ");
    } catch (error) {
      showToast(
        isSupabaseConfigured
          ? `تعذر رفع الصورة إلى Supabase: ${error instanceof Error ? error.message : String(error)}`
          : "الصورة دي مش صالحة",
        true,
      );
    }
  };

  const uploadMany = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    const urls: string[] = [];
    for (const file of files) {
      try {
        urls.push(isSupabaseConfigured ? await uploadStoreImage(file) : await fileToDataURL(file));
      } catch {
        // Skip invalid files, matching the original admin.
      }
    }
    if (urls.length) {
      const current = String(value).trim();
      onChange(`${current ? `${current}\n` : ""}${urls.join("\n")}`);
      showToast(`اترفع ${urls.length} صورة ✓ متنساش تحفظ`);
    } else {
      showToast("مفيش صور صالحة", true);
    }
  };

  if (field.type === "textarea") {
    return (
      <div>
        <label>{label}</label>
        <textarea rows={field.rows || 3} value={String(value)} dir={field.dir} onChange={(e) => onChange(e.target.value)} />
      </div>
    );
  }
  if (field.type === "number") {
    return (
      <div>
        <label>{label}</label>
        <input type="number" step={field.min !== undefined ? 1 : "any"} min={field.min} max={field.max} value={String(value)} onChange={(e) => onChange(e.target.value)} />
      </div>
    );
  }
  if (field.type === "color") {
    return (
      <div>
        <label>{label}</label>
        <input
          type="color"
          value={String(value || "#0B0D10")}
          style={{ height: 48, padding: 4 }}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }
  if (field.type === "checkbox") {
    return (
      <div className="check" style={{ alignSelf: "end", paddingBottom: 12 }}>
        <input
          id={checkboxId}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
        <label htmlFor={checkboxId} style={{ margin: 0 }}>
          {field.label}
        </label>
      </div>
    );
  }
  if (field.type === "select") {
    return (
      <div>
        <label>{label}</label>
        <select value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {(field.options?.(db) || []).map(([optionValue, optionLabel]) => (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (field.type === "image") {
    return (
      <div>
        <label>{label}</label>
        <div className="img-field">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={assetPath(String(value))}
            alt=""
            style={{ opacity: imageFailed ? 0.25 : 1 }}
            onError={() => setImageFailed(true)}
            onLoad={() => setImageFailed(false)}
          />
          <div className="grow">
            <input
              value={String(value)}
              placeholder="رابط صورة أو ارفع من جهازك"
              onChange={(e) => onChange(e.target.value)}
            />
            <label className="btn ghost small" style={{ cursor: "pointer", marginTop: 8 }}>
              📷 رفع صورة
              <input type="file" accept="image/*" hidden onChange={uploadOne} />
            </label>
          </div>
        </div>
      </div>
    );
  }
  if (field.type === "images") {
    return (
      <div>
        <label>{label}</label>
        <textarea
          rows={3}
          placeholder="رابط صورة في كل سطر"
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
        <label className="btn ghost small" style={{ cursor: "pointer", marginTop: 8 }}>
          📷 رفع صور
          <input type="file" accept="image/*" multiple hidden onChange={uploadMany} />
        </label>
      </div>
    );
  }
  return (
    <div>
      <label>{label}</label>
      <input
        value={String(value)}
        dir={field.dir}
        placeholder={field.placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function useAdminToast() {
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const showToast = (message: string, error = false) => {
    window.clearTimeout(timer.current);
    setToast({ message, error });
    timer.current = window.setTimeout(() => setToast(null), 3200);
  };
  return { toast, showToast };
}

/**
 * Publish-time safety net (also covers imported/reset data that never went
 * through a form): no negative money/stock/shipping, no duplicate slugs,
 * subcategories only under a main category, and products only in a main
 * category with a subcategory that belongs to it. Returns the first problem
 * in Arabic, or null when the store is safe to publish.
 */
function validateStoreForPublish(db: StoreData): string | null {
  const nonNegative = (value: unknown) => Number.isFinite(Number(value)) && Number(value) >= 0;
  if (!nonNegative(db.settings.shippingFee) || !nonNegative(db.settings.freeShippingOver)) {
    return "رسوم الشحن وحد الشحن المجاني لازم يكونوا صفر أو أكثر";
  }
  for (const entity of ["brands", "categories", "products"] as const) {
    const seen = new Set<string>();
    for (const item of db[entity]) {
      const slug = String(item.slug || "").trim().toLowerCase();
      if (!slug) return "في عنصر من غير رابط صفحة (slug) — راجع الماركات والتصنيفات والمنتجات";
      if (seen.has(slug)) return `رابط الصفحة (slug) مكرر: ${slug}`;
      seen.add(slug);
    }
  }
  const categoriesBySlug = new Map(db.categories.map((category) => [category.slug, category]));
  for (const category of db.categories) {
    const parentSlug = category.parentSlug || "";
    if (!parentSlug) continue;
    if (parentSlug === category.slug) return `التصنيف «${category.nameAr}» لا يمكن يكون داخل نفسه`;
    const parent = categoriesBySlug.get(parentSlug);
    if (!parent || parent.parentSlug) {
      return `التصنيف الفرعي «${category.nameAr}» لازم يكون داخل Collection رئيسية موجودة`;
    }
    if (db.categories.some((child) => child.parentSlug === category.slug)) {
      return `التصنيف «${category.nameAr}» تحته تصنيفات فرعية، فلا يمكن يكون فرعيًا هو نفسه`;
    }
  }
  for (const product of db.products) {
    if (!nonNegative(product.price) || !nonNegative(product.compareAt ?? 0)) {
      return `سعر المنتج «${product.nameAr}» لا يمكن يكون سالبًا`;
    }
    if (!Number.isInteger(Number(product.stock)) || Number(product.stock) < 0) {
      return `مخزون المنتج «${product.nameAr}» لازم يكون عددًا صحيحًا صفر أو أكثر`;
    }
    const category = categoriesBySlug.get(product.category);
    if (!category || category.parentSlug) {
      return `المنتج «${product.nameAr}» لازم يكون داخل Collection رئيسية موجودة`;
    }
    if (product.subcategory) {
      const subcategory = categoriesBySlug.get(product.subcategory);
      if (!subcategory || subcategory.parentSlug !== product.category) {
        return `التصنيف الفرعي للمنتج «${product.nameAr}» لا يتبع تصنيفه الرئيسي`;
      }
    }
    const brandSlugs = new Set(db.brands.map((brand) => brand.slug));
    const fitmentBrands = [
      ...(product.fitment?.entries || []).map((entry) => entry.brand),
      ...(product.fitment?.hiddenEntries || []).map((entry) => entry.brand),
    ];
    if (fitmentBrands.some((slug) => slug && !brandSlugs.has(slug))) {
      return `توافق المنتج «${product.nameAr}» مربوط بماركة مش موجودة (اتغير رابطها؟)`;
    }
  }
  return null;
}

export function AdminApp() {
  const hydrated = useHydrated();
  useDocumentTitle("لوحة تحكم AUTO ZONE");
  if (!hydrated) {
    return (
      <div className="admin-shell" dir="rtl" lang="ar">
        <div className="admin-wrap">
          <div className="skeleton" />
        </div>
      </div>
    );
  }
  return <AdminPanel />;
}

function AdminPanel() {
  const { refreshStore } = useStore();
  const [db, setDb] = useState<StoreData>(() => loadStore());
  const [unlocked, setUnlocked] = useState(
    () => !isSupabaseConfigured && window.sessionStorage.getItem("za_admin_unlocked") === "1",
  );
  const [hasPin, setHasPin] = useState(() => Boolean(window.localStorage.getItem("za_admin_pin")));
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [authChecking, setAuthChecking] = useState(isSupabaseConfigured);
  // Publishing is only allowed on a store copy fetched as admin (hidden items
  // included). adminDataReady flips true only after that fetch succeeds;
  // adminBaseline remembers exactly what was fetched so a publish can detect
  // that Supabase changed underneath this panel (another publish, an order
  // decrementing stock, ...).
  const [adminDataReady, setAdminDataReady] = useState(!isSupabaseConfigured);
  const [adminLoadError, setAdminLoadError] = useState("");
  const adminBaseline = useRef<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<TabKey>("products");
  const [editing, setEditing] = useState<{ entity: EntityKey; id: string | null } | null>(null);
  const { toast, showToast } = useAdminToast();

  const markDirty = () => setDirty(true);

  // Fetch the admin copy (hidden included) and only then open the panel.
  // The public copy is never loaded or saved from the admin page: publishing
  // it would delete hidden reviews/banners/FAQs and unhide hidden items.
  const loadAdminStore = async (): Promise<boolean> => {
    try {
      const fresh = await fetchStoreFromSupabase({ admin: true });
      if (!fresh) {
        setAdminDataReady(false);
        setAdminLoadError(
          "تعذر جلب نسخة الأدمن من Supabase. النشر مقفول لحد ما الجلب ينجح عشان البيانات المخفية ما تضيعش.",
        );
        return false;
      }
      setDb(fresh);
      adminBaseline.current = JSON.stringify(fresh);
      setAdminDataReady(true);
      setAdminLoadError("");
      setDirty(false);
      setEditing(null);
      return true;
    } catch (error) {
      setAdminDataReady(false);
      setAdminLoadError(
        `تعذر جلب نسخة الأدمن من Supabase: ${error instanceof Error ? error.message : String(error)}. النشر مقفول لحد ما الجلب ينجح.`,
      );
      return false;
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    (async () => {
      try {
        const session = await getAdminSession();
        if (cancelled) return;
        if (session?.isAdmin) {
          setAdminEmail(session.user.email || "");
          const loaded = await loadAdminStore();
          if (!cancelled && loaded) setUnlocked(true);
        }
      } catch (error) {
        if (!cancelled) {
          setAdminLoadError(
            `تعذر التحقق من جلسة الأدمن: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs once on mount; loadAdminStore only touches state setters/refs.
  }, []);

  const unlock = async (event: FormEvent) => {
    event.preventDefault();
    if (isSupabaseConfigured) {
      try {
        const session = await signInAdmin(email.trim(), password);
        setAdminEmail(session.user.email || email.trim());
        // Refetch the admin copy after a fresh sign-in, before opening the
        // panel: whatever local/public copy was on this device is not a safe
        // base for publishing.
        const loaded = await loadAdminStore();
        if (!loaded) {
          showToast("تم تسجيل الدخول، لكن جلب بيانات الأدمن فشل — اللوحة مش هتفتح قبل نجاح الجلب", true);
          return;
        }
        setUnlocked(true);
        showToast("تم تسجيل الدخول ✓");
      } catch (error) {
        showToast(
          `تعذر تسجيل الدخول: ${error instanceof Error ? error.message : String(error)}`,
          true,
        );
      }
      return;
    }
    const value = pin.trim();
    if (value.length < 4) {
      showToast("الرقم السري 4 خانات على الأقل", true);
      return;
    }
    const hash = await hashPin(value);
    const saved = window.localStorage.getItem("za_admin_pin");
    if (!saved) {
      window.localStorage.setItem("za_admin_pin", hash);
      setHasPin(true);
    } else if (saved !== hash) {
      showToast("رقم سري غلط", true);
      return;
    }
    window.sessionStorage.setItem("za_admin_unlocked", "1");
    setUnlocked(true);
  };

  const retryLoadAdmin = async () => {
    if (
      dirty &&
      !window.confirm(
        "إعادة جلب نسخة الأدمن هتستبدل تعديلاتك غير المنشورة في اللوحة. صدّر نسخة JSON الأول لو محتاجها. متأكد؟",
      )
    ) {
      return;
    }
    const loaded = await loadAdminStore();
    if (loaded) {
      setUnlocked(true);
      showToast("اتجلبت نسخة الأدمن ✓");
    }
  };

  const publish = async () => {
    if (isSupabaseConfigured && !adminDataReady) {
      showToast("النشر مقفول: لازم جلب نسخة الأدمن ينجح الأول", true);
      return;
    }
    const problem = validateStoreForPublish(db);
    if (problem) {
      showToast(`مش هننشر: ${problem}`, true);
      return;
    }
    setPublishing(true);
    try {
      if (isSupabaseConfigured) {
        // Re-fetch and compare before overwriting: if Supabase changed since
        // this panel loaded (another publish, an order taking stock, ...),
        // stop instead of silently rolling those changes back.
        const fresh = await fetchStoreFromSupabase({ admin: true });
        if (!fresh) {
          setAdminDataReady(false);
          setAdminLoadError("تعذر إعادة جلب نسخة الأدمن قبل النشر. النشر اتوقف والبيانات زي ما هي.");
          showToast("اتوقف النشر: تعذر إعادة جلب نسخة الأدمن", true);
          return;
        }
        if (adminBaseline.current !== null && JSON.stringify(fresh) !== adminBaseline.current) {
          setAdminLoadError(
            "بيانات Supabase اتغيرت من ساعة ما اللوحة اتفتحت (نشر تاني أو طلب نقص مخزون مثلًا). النشر اتوقف عشان ما يرجعش بالتغييرات دي. صدّر تعديلاتك JSON، وبعدين أعد جلب نسخة الأدمن وطبّق تعديلاتك عليها.",
          );
          showToast("اتوقف النشر: بيانات Supabase اتغيرت من ساعة فتح اللوحة", true);
          return;
        }
      }
      const cleanDb = cloneStore(db);
      for (const review of cleanDb.reviews || []) {
        review.name = optionalReviewCaption(review.name);
        review.nameAr = optionalReviewCaption(review.nameAr);
        review.product = optionalReviewCaption(review.product);
        review.productAr = optionalReviewCaption(review.productAr);
      }
      if (isSupabaseConfigured) {
        await publishStoreToSupabase(cleanDb);
        // Re-baseline on what Supabase actually holds now, so the next
        // publish compares against reality instead of this panel's copy.
        const published = await fetchStoreFromSupabase({ admin: true }).catch(() => null);
        if (published) {
          setDb(published);
          adminBaseline.current = JSON.stringify(published);
          setAdminDataReady(true);
          setAdminLoadError("");
        } else {
          setAdminDataReady(false);
          setAdminLoadError(
            "النشر تم، لكن إعادة جلب نسخة الأدمن بعده فشلت. النشر الجاي مقفول لحد ما الجلب ينجح.",
          );
        }
      } else {
        setDb(cleanDb);
        saveStore(cleanDb);
      }
      refreshStore();
      setDirty(false);
      showToast(
        isSupabaseConfigured
          ? "اتنشر على Supabase ✓ التعديلات هتظهر على كل الأجهزة"
          : "اتنشر ✓ افتح المتجر وهتلاقي التعديلات ظهرت",
      );
    } catch (error) {
      showToast(`حصلت مشكلة في الحفظ: ${error instanceof Error ? error.message : String(error)}`, true);
    } finally {
      setPublishing(false);
    }
  };

  const signOut = async () => {
    await signOutAdmin();
    setUnlocked(false);
    setAdminEmail("");
    setPassword("");
    setAdminDataReady(false);
    setAdminLoadError("");
    adminBaseline.current = null;
  };

  const preview = () => {
    saveDraft(db);
    window.open("/?preview=1", "_blank", "noopener,noreferrer");
    showToast("اتفتحت المعاينة في تاب جديد (مسودة قبل النشر)");
  };

  const exportAll = () => {
    const blob = new Blob([exportStoreJSON(db)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "auto-zone-store-backup.json";
    link.click();
    URL.revokeObjectURL(url);
    showToast("اتصدّرت نسخة كاملة من بيانات المتجر ✓");
  };

  const importAll = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setDb(importStoreJSON(await file.text()));
      setEditing(null);
      markDirty();
      showToast("تم الاستيراد ✓ راجع البيانات وبعدين اضغط «حفظ ونشر»");
    } catch {
      showToast("الملف ده مش نسخة متجر صحيحة", true);
    }
  };

  const resetDemo = () => {
    if (
      window.confirm(
        isSupabaseConfigured
          ? "هترجع البيانات التجريبية في اللوحة. اضغط «حفظ ونشر» بعدها لو عايز تستبدل بيانات Supabase. متأكد؟"
          : "هترجع كل البيانات التجريبية وتمسح تعديلاتك من المتصفح ده. متأكد؟",
      )
    ) {
      resetStore();
      setDb(loadStore());
      refreshStore();
      setDirty(false);
      setEditing(null);
      showToast("رجعنا للبيانات التجريبية");
    }
  };

  const updateDb = (next: StoreData) => {
    setDb(next);
    markDirty();
  };

  if (!unlocked) {
    return (
      <div className="admin-shell" dir="rtl" lang="ar">
        <div className="admin-wrap">
          <div className="panel gate">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/logo/logo-horizontal-dark.svg"
              alt="AUTO ZONE"
              style={{ height: 44, marginBottom: 18, width: "auto" }}
            />
            <h1>لوحة تحكم AUTO ZONE</h1>
            <p className="muted" style={{ margin: "8px 0 18px" }}>
              {isSupabaseConfigured
                ? "سجّل دخولك بحساب الأدمن المسجل في Supabase."
                : hasPin
                  ? "ادخل الرقم السري للدخول."
                  : "أول مرة: اختر رقم سري للوحة التحكم (4 أرقام على الأقل) واحفظه عندك."}
            </p>
            <form onSubmit={unlock}>
              {isSupabaseConfigured ? (
                <>
                  <div style={{ marginBottom: 14 }}>
                    <label>البريد الإلكتروني</label>
                    <input
                      type="email"
                      autoComplete="username"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                  <div style={{ marginBottom: 14 }}>
                    <label>كلمة المرور</label>
                    <input
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </div>
                </>
              ) : (
                <div style={{ marginBottom: 14 }}>
                  <label>الرقم السري</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="current-password"
                    required
                    value={pin}
                    onChange={(event) => setPin(event.target.value)}
                  />
                </div>
              )}
              <button
                className="btn"
                style={{ width: "100%", justifyContent: "center" }}
                type="submit"
                disabled={authChecking}
              >
                {authChecking
                  ? "جارٍ التحقق…"
                  : isSupabaseConfigured || hasPin
                    ? "دخول"
                    : "تعيين الرقم والدخول"}
              </button>
            </form>
            {adminLoadError ? (
              <div className="warn" role="alert">
                {adminLoadError}
                {adminEmail ? (
                  <div style={{ marginTop: 10 }}>
                    <button className="btn ghost small" type="button" onClick={retryLoadAdmin}>
                      إعادة جلب نسخة الأدمن
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="warn">
              {isSupabaseConfigured
                ? "الدخول محمي بـ Supabase Auth، والنشر والطلبات والصور محمية بقواعد RLS ودور admin في profiles."
                : "تنبيه: دي حماية محلية على الجهاز ده للتجربة. فعّل متغيرات Supabase عشان تستخدم تسجيل دخول حقيقي وقواعد RLS — انظر BACKEND.md."}
            </div>
            <Link className="btn ghost" href="/">
              فتح المتجر
            </Link>
          </div>
        </div>
        {toast ? <div className={`admin-toast ${toast.error ? "err" : ""}`}>{toast.message}</div> : null}
      </div>
    );
  }

  const renderTab = () => {
    if (editing) {
      return (
        <EntityForm
          key={`${editing.entity}-${editing.id || "new"}`}
          db={db}
          entity={editing.entity}
          id={editing.id}
          onCancel={() => setEditing(null)}
          onSave={(next) => {
            updateDb(next);
            setEditing(null);
            showToast("اتحفظ ✓ اضغط «حفظ ونشر» عشان يظهر في المتجر");
          }}
          showToast={showToast}
        />
      );
    }
    if (tab in ENTITIES) {
      return (
        <EntityList
          db={db}
          entity={tab as EntityKey}
          onEdit={(entity, id) => {
            setEditing({ entity, id });
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onUpdate={updateDb}
          showToast={showToast}
        />
      );
    }
    if (tab === "settings") {
      return (
        <KeyForm
          key={`settings-${JSON.stringify(db.settings)}`}
          title="إعدادات المتجر"
          db={db}
          fields={SETTINGS_FIELDS}
          initial={db.settings as unknown as Record<string, unknown>}
          showToast={showToast}
          onSave={(values) => {
            const next = cloneStore(db);
            const settings = next.settings as unknown as Record<string, unknown>;
            for (const field of SETTINGS_FIELDS) {
              if (["facebook", "instagram", "tiktok"].includes(field.key)) {
                next.settings.social[field.key] = String(values[field.key] ?? "");
              } else if (field.key.startsWith("color")) {
                const colorKey = {
                  colorBg: "bg",
                  colorSurface: "surface",
                  colorText: "text",
                  colorAccent: "accent",
                }[field.key];
                if (colorKey) next.settings.colors[colorKey] = String(values[field.key] ?? "");
              } else {
                settings[field.key] = values[field.key];
              }
            }
            updateDb(next);
            showToast("اتحفظت الإعدادات ✓ اضغط «حفظ ونشر»");
          }}
        />
      );
    }
    if (tab === "hero") {
      return (
        <>
          <KeyForm
            key={`hero-${JSON.stringify(db.hero)}`}
            title="الهيرو الرئيسي"
            db={db}
            fields={HERO_FIELDS}
            initial={db.hero as unknown as Record<string, unknown>}
            showToast={showToast}
            onSave={(values) => {
              const next = cloneStore(db);
              Object.assign(next.hero, values);
              updateDb(next);
              showToast("اتحفظ الهيرو ✓ اضغط «حفظ ونشر»");
            }}
          />
          <EntityList
            db={db}
            entity="banners"
            onEdit={(entity, id) => {
              setEditing({ entity, id });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onUpdate={updateDb}
            showToast={showToast}
          />
        </>
      );
    }
    if (tab === "homeTexts") {
      const fields = Object.keys(db.homeTexts).map<FieldDef>((key) => ({
        key,
        label: key,
        dir: key.endsWith("En") ? "ltr" : undefined,
      }));
      return (
        <>
          <KeyForm
            key={`homeTexts-${JSON.stringify(db.homeTexts)}`}
            title="نصوص أقسام الصفحة الرئيسية (عربي/إنجليزي)"
            db={db}
            fields={fields}
            initial={db.homeTexts}
            showToast={showToast}
            onSave={(values) => {
              const next = cloneStore(db);
              for (const key of Object.keys(next.homeTexts)) next.homeTexts[key] = String(values[key] ?? "");
              updateDb(next);
              showToast("اتحفظت النصوص ✓ اضغط «حفظ ونشر»");
            }}
          />
          <div className="panel">
            <h2 style={{ marginBottom: 12 }}>أقسام الثقة</h2>
            <p className="muted">
              تتعدل من تصدير/استيراد JSON حالياً، أو اطلب تعديلها. العناوين الحالية:{" "}
              {db.trust.map((item) => item.titleAr).join("، ")}
            </p>
          </div>
        </>
      );
    }
    if (tab === "policies") {
      return (
        <>
          {Object.entries(db.policies).map(([key, policy]) => (
            <PolicyForm
              key={`${key}-${JSON.stringify(policy)}`}
              db={db}
              policyKey={key}
              policy={policy}
              showToast={showToast}
              onSave={(next) => {
                updateDb(next);
                showToast("اتحفظت السياسة ✓ اضغط «حفظ ونشر»");
              }}
            />
          ))}
        </>
      );
    }
    if (tab === "orders") return <OrdersTab showToast={showToast} />;
    if (tab === "analytics") return <AdminAnalyticsTab />;
    if (tab === "newsletter") return <NewsletterTab />;
    return (
      <>
        <div className="panel">
          <h2 style={{ marginBottom: 12 }}>نسخ احتياطي واستعادة</h2>
          <p className="muted">
            صدّر نسخة كاملة من كل بيانات المتجر (إعدادات، منتجات، ماركات، آراء، سياسات) واحفظها عندك.
            الاستيراد بيستبدل البيانات الحالية في اللوحة، وبعدين تضغط «حفظ ونشر».
          </p>
          <div className="admin-row">
            <button className="btn" onClick={exportAll}>
              تصدير نسخة كاملة JSON
            </button>
            <label className="btn ghost" style={{ cursor: "pointer" }}>
              استيراد نسخة
              <input type="file" accept=".json" hidden onChange={importAll} />
            </label>
            <button className="btn ghost" onClick={resetDemo}>
              إعادة تعيين للبيانات التجريبية
            </button>
          </div>
        </div>
        <div className="panel">
          <h2 style={{ marginBottom: 12 }}>
            {isSupabaseConfigured ? "Supabase متصل" : "Supabase غير مفعّل بعد"}
          </h2>
          <p className="muted">
            {isSupabaseConfigured
              ? "النشر بيحفظ بيانات المتجر في Supabase وبيوصل لكل الأجهزة، والطلبات بتتسجل في قاعدة البيانات، والصور بتترفع على Storage، والدخول محمي بـ Auth وRLS."
              : "الكود جاهز للربط، لكن متغيرات NEXT_PUBLIC_SUPABASE_URL وNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY غير موجودة، فاللوحة شغالة محليًا مؤقتًا. خطوات الإعداد في ملف BACKEND.md."}
          </p>
        </div>
      </>
    );
  };

  return (
    <div className="admin-shell" dir="rtl" lang="ar">
      <div className="admin-wrap">
        <div className="admin-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetPath(db.settings.logo)} alt="AUTO ZONE" />
          <div>
            <h1>لوحة تحكم {db.settings.storeName}</h1>
            <p className="muted small">
              عدّل أي حاجة من هنا وهتظهر في المتجر بعد «حفظ ونشر».{" "}
              {isSupabaseConfigured
                ? `متصل بـ Supabase${adminEmail ? ` (${adminEmail})` : ""}. `
                : "وضع محلي: Supabase غير مفعّل. "}
              {dirty ? <span className="dirty">● تعديلات غير منشورة</span> : null}
            </p>
          </div>
        </div>
        {adminLoadError ? (
          <div className="warn" role="alert" style={{ marginTop: 10 }}>
            {adminLoadError}
            <div style={{ marginTop: 10 }}>
              <button className="btn ghost small" type="button" onClick={retryLoadAdmin}>
                إعادة جلب نسخة الأدمن
              </button>
            </div>
          </div>
        ) : null}
        <div className="admin-row" style={{ marginTop: 6 }}>
          <button
            className="btn"
            onClick={publish}
            disabled={publishing || (isSupabaseConfigured && !adminDataReady)}
          >
            {publishing ? "جارٍ النشر…" : "💾 حفظ ونشر في المتجر"}
          </button>
          <button className="btn ghost" onClick={preview}>
            👁 معاينة قبل النشر
          </button>
          <Link className="btn ghost" href="/" target="_blank" rel="noopener noreferrer">
            فتح المتجر
          </Link>
          <button className="btn ghost" onClick={exportAll}>
            تصدير نسخة كاملة JSON
          </button>
          <label className="btn ghost" style={{ cursor: "pointer" }}>
            استيراد نسخة
            <input type="file" accept=".json" hidden onChange={importAll} />
          </label>
          {isSupabaseConfigured ? (
            <button className="btn ghost" onClick={signOut}>
              تسجيل الخروج
            </button>
          ) : null}
        </div>
        <nav className="tabs">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              className={`tab ${tab === id ? "on" : ""}`}
              onClick={() => {
                setTab(id);
                setEditing(null);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div>{renderTab()}</div>
      </div>
      {toast ? (
        <div className={`admin-toast ${toast.error ? "err" : ""}`} role="status">
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}

function sortedItems(db: StoreData, entity: EntityKey): AdminItem[] {
  return (db[entity] as unknown as AdminItem[]).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
}

function EntityList({
  db,
  entity,
  onEdit,
  onUpdate,
  showToast,
}: {
  db: StoreData;
  entity: EntityKey;
  onEdit: (entity: EntityKey, id: string | null) => void;
  onUpdate: (db: StoreData) => void;
  showToast: (message: string, error?: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const config = ENTITIES[entity];
  const items = sortedItems(db, entity);
  const filtered = items.filter((item) =>
    String(
      optionalReviewCaption(item.nameAr) ||
        optionalReviewCaption(item.name) ||
        item.qAr ||
        item.titleAr ||
        "",
    ).toLowerCase()
      .includes(query.toLowerCase()),
  );

  const replaceItems = (nextItems: AdminItem[]) => {
    const next = cloneStore(db);
    (next[entity] as unknown as AdminItem[]) = nextItems;
    onUpdate(next);
  };

  const move = (id: string, direction: number) => {
    const nextItems = sortedItems(db, entity).map((item) => ({ ...item }));
    const index = nextItems.findIndex((item) => item.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= nextItems.length) return;
    [nextItems[index], nextItems[target]] = [nextItems[target], nextItems[index]];
    nextItems.forEach((item, itemIndex) => {
      item.order = itemIndex + 1;
    });
    replaceItems(nextItems);
  };

  const toggleHidden = (id: string) => {
    const nextItems = (db[entity] as unknown as AdminItem[]).map((item) =>
      item.id === id ? { ...item, hidden: !item.hidden } : item,
    );
    const changed = nextItems.find((item) => item.id === id);
    replaceItems(nextItems);
    showToast(changed?.hidden ? "اتخفى من المتجر (بعد النشر)" : "هيظهر في المتجر (بعد النشر)");
  };

  const deleteItem = (id: string) => {
    const item = items.find((candidate) => candidate.id === id);
    // Reference check: deleting a brand/category that products still point
    // at would orphan them (and the publish would fail or drop fitments).
    // Hide it instead, or move the products first.
    if (entity === "brands" && item) {
      const slug = String(item.slug || "");
      const used = db.products.filter(
        (product) =>
          (product.fitment?.brands || []).includes(slug) ||
          (product.fitment?.entries || []).some((entry) => entry.brand === slug) ||
          (product.fitment?.hiddenEntries || []).some((entry) => entry.brand === slug),
      ).length;
      if (used) {
        showToast(`الماركة دي مربوطة بـ ${used} منتج، فمش هتتحذف. اخفيها بدل الحذف أو شيل ربط المنتجات الأول.`, true);
        return;
      }
    }
    if (entity === "categories" && item) {
      const slug = String(item.slug || "");
      const usedByProducts = db.products.filter(
        (product) => product.category === slug || product.subcategory === slug,
      ).length;
      const children = db.categories.filter((category) => category.parentSlug === slug).length;
      if (usedByProducts || children) {
        showToast(
          `التصنيف ده مربوط بـ ${usedByProducts} منتج و${children} تصنيف فرعي، فمش هيتحذف. اخفيه بدل الحذف أو انقل المنتجات والفرعيات الأول.`,
          true,
        );
        return;
      }
    }
    const name =
      optionalReviewCaption(item?.nameAr) ||
      optionalReviewCaption(item?.name) ||
      String(item?.qAr || item?.titleAr || "") ||
      (entity === "reviews" ? "رأي عميل" : "");
    if (window.confirm(`متأكد إنك عايز تحذف «${name}»؟ تقدر تخفيه بدل الحذف.`)) {
      replaceItems((db[entity] as unknown as AdminItem[]).filter((candidate) => candidate.id !== id));
      showToast("اتحذف (بعد النشر يختفي من المتجر)");
    }
  };

  const cell = (item: AdminItem, [key, , type]: [string, string, string?]) => {
    if (type === "img") {
      return item[key] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="thumb" src={assetPath(String(item[key]))} alt="" />
      ) : (
        "—"
      );
    }
    if (type === "img0") {
      const images = item[key] as string[] | undefined;
      return images?.[0] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="thumb" src={assetPath(images[0])} alt="" />
      ) : (
        "—"
      );
    }
    if (type === "bool") return item[key] ? "⭐" : "—";
    if (type === "state") {
      return item.hidden ? (
        <span className="hidden-badge">مخفي</span>
      ) : (
        <span className="live-badge">ظاهر</span>
      );
    }
    if (type === "money") return `${Number(item[key]).toLocaleString("ar-EG")} ج.م`;
    const text =
      entity === "reviews" ? optionalReviewCaption(item[key]) : String(item[key] ?? "").trim();
    return text || "—";
  };

  return (
    <div className="panel">
      <div className="admin-row" style={{ margin: "0 0 8px", justifyContent: "space-between" }}>
        <h2>
          {config.title} ({items.length})
        </h2>
        <input
          className="admin-search"
          placeholder="بحث…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="بحث"
        />
        <button className="btn" onClick={() => onEdit(entity, null)}>
          + {config.addLabel}
        </button>
      </div>
      <p className="muted small">
        الترتيب بأزرار ↑ ↓ بيأثر على ظهور العناصر في المتجر والسلايدرز. الإخفاء بيخفي العنصر من غير حذف.
      </p>
      <table>
        <thead>
          <tr>
            {config.columns.map((column) => (
              <th key={column[0]}>{column[1]}</th>
            ))}
            <th>ترتيب</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {filtered.map((item) => {
            const originalIndex = items.findIndex((candidate) => candidate.id === item.id);
            return (
              <tr key={item.id}>
                {config.columns.map((column) => (
                  <td key={column[0]}>{cell(item, column)}</td>
                ))}
                <td style={{ whiteSpace: "nowrap" }}>
                  <button
                    className="btn ghost small"
                    onClick={() => move(item.id, -1)}
                    disabled={originalIndex === 0}
                    aria-label="لأعلى"
                  >
                    ↑
                  </button>{" "}
                  <button
                    className="btn ghost small"
                    onClick={() => move(item.id, 1)}
                    disabled={originalIndex === items.length - 1}
                    aria-label="لأسفل"
                  >
                    ↓
                  </button>
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="btn ghost small" onClick={() => toggleHidden(item.id)}>
                    {item.hidden ? "إظهار" : "إخفاء"}
                  </button>{" "}
                  <button className="btn ghost small" onClick={() => onEdit(entity, item.id)}>
                    تعديل
                  </button>{" "}
                  <button className="btn ghost small" onClick={() => deleteItem(item.id)}>
                    حذف
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function EntityForm({
  db,
  entity,
  id,
  onCancel,
  onSave,
  showToast,
}: {
  db: StoreData;
  entity: EntityKey;
  id: string | null;
  onCancel: () => void;
  onSave: (db: StoreData) => void;
  showToast: (message: string, error?: boolean) => void;
}) {
  const config = ENTITIES[entity];
  const existing = id
    ? (db[entity] as unknown as AdminItem[]).find((item) => item.id === id)
    : undefined;
  const initialItem = useMemo<AdminItem>(() => {
    const item = existing ? structuredClone(existing) : config.blank(db);
    if (entity === "reviews") {
      item.name = optionalReviewCaption(item.name);
      item.nameAr = optionalReviewCaption(item.nameAr);
      item.product = optionalReviewCaption(item.product);
      item.productAr = optionalReviewCaption(item.productAr);
    }
    if (entity === "products") {
      const fitment = (item.fitment || {}) as Record<string, unknown>;
      item.yearFrom = fitment.yearFrom;
      item.yearTo = fitment.yearTo;
      item.models = fitment.models || [];
    }
    return item;
    // The form is keyed by entity/id in the parent, so initial values are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [values, setValues] = useState<Record<string, FieldValue>>(() =>
    Object.fromEntries(config.fields.map((field) => [field.key, displayValue(field, initialItem[field.key])])),
  );
  const [fitUniversal, setFitUniversal] = useState<boolean>(() => {
    const fitment = (initialItem.fitment || {}) as { brands?: string[]; universal?: boolean };
    return Boolean(fitment.universal) || (fitment.brands || []).includes("all");
  });
  const [fitEntries, setFitEntries] = useState<FitEntry[]>(() => {
    const fitment = (initialItem.fitment || {}) as {
      brands?: string[]; models?: string[]; yearFrom?: number; yearTo?: number; entries?: FitEntry[];
    };
    if (fitment.entries?.length) return structuredClone(fitment.entries);
    return (fitment.brands || [])
      .filter((brand) => brand !== "all")
      .map((brand) => ({
        brand,
        models: fitment.models || [],
        yearFrom: fitment.yearFrom || 2015,
        yearTo: fitment.yearTo || 2026,
      }));
  });
  const [hiddenFitEntries, setHiddenFitEntries] = useState<FitEntry[]>(() => {
    const fitment = (initialItem.fitment || {}) as { hiddenEntries?: FitEntry[] };
    return structuredClone(fitment.hiddenEntries || []);
  });
  const [specs, setSpecs] = useState<ProductSpec[]>(() =>
    Array.isArray(initialItem.specs) ? structuredClone(initialItem.specs as ProductSpec[]) : [],
  );
  const existingTitle =
    optionalReviewCaption(existing?.nameAr) ||
    optionalReviewCaption(existing?.name) ||
    String(existing?.qAr || existing?.titleAr || "") ||
    (entity === "reviews" ? "رأي عميل" : "");
  const title = existing ? `تعديل: ${existingTitle}` : config.addLabel;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const converted: Record<string, unknown> = {};
    for (const field of config.fields) {
      converted[field.key] = convertedValue(field, values[field.key]);
      if (field.required) {
        const value = converted[field.key];
        if (value === "" || value === 0 || (Array.isArray(value) && !value.length)) {
          showToast(`حقل مطلوب ناقص: ${field.label}`, true);
          return;
        }
      }
    }

    if (entity === "products") {
      for (const key of ["price", "compareAt"] as const) {
        if (!Number.isFinite(Number(converted[key])) || Number(converted[key]) < 0) {
          showToast("السعر لا يمكن يكون سالبًا", true);
          return;
        }
      }
      if (!Number.isInteger(Number(converted.stock)) || Number(converted.stock) < 0) {
        showToast("المخزون لازم يكون عددًا صحيحًا صفر أو أكثر", true);
        return;
      }
      const category = db.categories.find((candidate) => candidate.slug === converted.category);
      if (!category || category.parentSlug) {
        showToast("اختر Collection رئيسية موجودة للمنتج", true);
        return;
      }
      if (converted.subcategory) {
        const subcategory = db.categories.find(
          (candidate) => candidate.slug === converted.subcategory,
        );
        if (!subcategory || subcategory.parentSlug !== converted.category) {
          showToast("التصنيف الفرعي المختار لا يتبع التصنيف الرئيسي للمنتج", true);
          return;
        }
      }
    }

    if (entity === "categories" && converted.parentSlug) {
      const parent = db.categories.find((candidate) => candidate.slug === converted.parentSlug);
      if (!parent || parent.parentSlug || (existing && parent.slug === existing.slug)) {
        showToast("التصنيف الفرعي لازم يكون داخل Collection رئيسية موجودة ومختلفة عنه", true);
        return;
      }
      if (id && db.categories.some((child) => child.parentSlug === existing?.slug)) {
        showToast("التصنيف ده تحته تصنيفات فرعية، فلا يمكن يكون فرعيًا هو نفسه", true);
        return;
      }
    }

    if (entity === "products" && !fitUniversal) {
      const validEntries = fitEntries.filter((entry) => entry.brand);
      if (!validEntries.length && !hiddenFitEntries.length) {
        showToast("اختر «يناسب كل السيارات» أو ضيف ماركة متوافقة واحدة على الأقل", true);
        return;
      }
      if (validEntries.some((entry) => entry.yearFrom > entry.yearTo)) {
        showToast("سنة البداية لازم تكون قبل سنة النهاية في توافق السيارات", true);
        return;
      }
    }

    const next = cloneStore(db);
    const items = next[entity] as unknown as AdminItem[];
    let item = id ? items.find((candidate) => candidate.id === id) : undefined;
    if (!item) {
      item = {
        ...config.blank(next),
        id: `${entity.slice(0, -1)}-${Date.now()}`,
        order: items.length + 1,
      };
      items.push(item);
    }
    Object.assign(item, converted);
    if (entity === "reviews") {
      item.nameAr = optionalReviewCaption(item.nameAr);
      item.name = optionalReviewCaption(item.name);
      item.productAr = optionalReviewCaption(item.productAr);
      item.product = optionalReviewCaption(item.product);
    }
    if ("slug" in item) {
      // Keep an existing slug byte-for-byte (links may point at it); only
      // generate one when the field was left empty.
      item.slug =
        String(item.slug || "").trim() ||
        slugify(String(item.name || item.nameAr || "")) ||
        item.id;
      const duplicate = items.some(
        (candidate) =>
          candidate.id !== item.id &&
          String(candidate.slug || "").trim().toLowerCase() === String(item.slug).toLowerCase(),
      );
      if (duplicate) {
        showToast(`رابط الصفحة (slug) «${String(item.slug)}» مستخدم قبل كده — غيّره`, true);
        return;
      }
    }
    if (entity === "products") {
      const entries = fitUniversal ? [] : fitEntries.filter((entry) => entry.brand);
      item.fitment = {
        brands: fitUniversal ? ["all"] : [...new Set(entries.map((entry) => entry.brand))],
        models: [...new Set(entries.flatMap((entry) => entry.models))],
        yearFrom: entries.length ? Math.min(...entries.map((entry) => entry.yearFrom)) : 2015,
        yearTo: entries.length ? Math.max(...entries.map((entry) => entry.yearTo)) : 2026,
        universal: fitUniversal,
        entries,
        hiddenEntries: hiddenFitEntries.filter((entry) => entry.brand),
      };
      item.specs = specs
        .map((spec) => ({
          kAr: spec.kAr.trim(),
          vAr: spec.vAr.trim(),
          kEn: spec.kEn.trim() || spec.kAr.trim(),
          vEn: spec.vEn.trim() || spec.vAr.trim(),
        }))
        .filter((spec) => spec.kAr || spec.kEn);
      item.featured = Boolean(item.bestSeller);
      delete item.yearFrom;
      delete item.yearTo;
      delete item.models;
    }
    onSave(next);
  };

  return (
    <form className="panel" onSubmit={submit}>
      <h2 style={{ marginBottom: 18 }}>{title}</h2>
      <div className="admin-grid">
        {config.fields.map((field) => (
          <AdminField
            key={field.key}
            db={db}
            field={field}
            value={values[field.key]}
            showToast={showToast}
            onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
          />
        ))}
      </div>

      {entity === "products" ? (
        <>
          <div style={{ marginTop: 16 }}>
            <label>توافق السيارات (ماركة / موديل / سنة)</label>
            <label className="check" style={{ display: "block", margin: "8px 0" }}>
              <input
                type="checkbox"
                checked={fitUniversal}
                onChange={(event) => setFitUniversal(event.target.checked)}
              />{" "}
              يناسب كل السيارات (منتج عام)
            </label>
            {!fitUniversal ? (
              <>
                {fitEntries.map((entry, index) => {
                  const entryBrand = db.brands.find((brand) => brand.slug === entry.brand);
                  return (
                    <div className="fit-entry" key={index}>
                      <select
                        value={entry.brand}
                        aria-label="الماركة"
                        onChange={(event) =>
                          setFitEntries((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, brand: event.target.value, models: [] }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value="">اختر الماركة</option>
                        {db.brands.map((brand) => (
                          <option key={brand.slug} value={brand.slug}>
                            {brand.nameAr || brand.name} — {brand.name}
                          </option>
                        ))}
                      </select>
                      <div className="fit-models">
                        {(entryBrand?.models || []).map((model) => (
                          <label className="check" key={model}>
                            <input
                              type="checkbox"
                              checked={entry.models.includes(model)}
                              onChange={(event) =>
                                setFitEntries((current) =>
                                  current.map((item, itemIndex) =>
                                    itemIndex === index
                                      ? {
                                          ...item,
                                          models: event.target.checked
                                            ? [...item.models, model]
                                            : item.models.filter((value) => value !== model),
                                        }
                                      : item,
                                  ),
                                )
                              }
                            />{" "}
                            {model}
                          </label>
                        ))}
                        {entryBrand && !entry.models.length ? (
                          <span className="muted small">من غير اختيار = كل موديلات الماركة</span>
                        ) : null}
                      </div>
                      <input
                        type="number"
                        aria-label="من سنة"
                        value={entry.yearFrom}
                        onChange={(event) =>
                          setFitEntries((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, yearFrom: Number(event.target.value) || 2015 }
                                : item,
                            ),
                          )
                        }
                      />
                      <input
                        type="number"
                        aria-label="حتى سنة"
                        value={entry.yearTo}
                        onChange={(event) =>
                          setFitEntries((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, yearTo: Number(event.target.value) || 2026 }
                                : item,
                            ),
                          )
                        }
                      />
                      <button
                        className="btn ghost small"
                        type="button"
                        onClick={() =>
                          setFitEntries((current) => current.filter((_, itemIndex) => itemIndex !== index))
                        }
                      >
                        حذف
                      </button>
                    </div>
                  );
                })}
                <button
                  className="btn ghost small"
                  type="button"
                  onClick={() =>
                    setFitEntries((current) => [
                      ...current,
                      { brand: "", models: [], yearFrom: 2015, yearTo: 2026 },
                    ])
                  }
                >
                  + إضافة ماركة متوافقة
                </button>
                {hiddenFitEntries.length ? (
                  <div style={{ marginTop: 14 }}>
                    <p className="muted small">
                      سطور توافق مخفية مؤقتًا (مش ظاهرة للعميل ومش ممسوحة). لإظهار سطر، اظهر
                      الماركة والموديل الأول من تبويب الماركات، وبعدين دوس «إظهار السطر» هنا واحفظ
                      وانشر.
                    </p>
                    {hiddenFitEntries.map((entry, index) => {
                      const entryBrand = db.brands.find((brand) => brand.slug === entry.brand);
                      return (
                        <div className="fit-entry" key={`hidden-${index}`}>
                          <span>
                            {entryBrand ? `${entryBrand.nameAr || entryBrand.name} — ${entryBrand.name}` : entry.brand}
                            {entry.models.length ? ` · ${entry.models.join("، ")}` : " · كل الموديلات"}
                            {` · ${entry.yearFrom}–${entry.yearTo}`}
                          </span>
                          <button
                            className="btn ghost small"
                            type="button"
                            onClick={() => {
                              setFitEntries((current) => [...current, entry]);
                              setHiddenFitEntries((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index),
                              );
                            }}
                          >
                            إظهار السطر
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
          <div style={{ marginTop: 16 }}>
            <label>المواصفات (عربي / إنجليزي)</label>
            <div>
              {specs.map((spec, index) => (
                <div className="spec-row" key={index}>
                  {(["kAr", "vAr", "kEn", "vEn"] as const).map((key) => (
                    <input
                      key={key}
                      placeholder={
                        key === "kAr"
                          ? "المواصفة عربي"
                          : key === "vAr"
                            ? "القيمة عربي"
                            : key === "kEn"
                              ? "Spec EN"
                              : "Value EN"
                      }
                      dir={key.endsWith("En") ? "ltr" : undefined}
                      value={spec[key]}
                      onChange={(event) =>
                        setSpecs((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, [key]: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  ))}
                  <button
                    className="btn ghost small"
                    type="button"
                    onClick={() => setSpecs((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    حذف
                  </button>
                </div>
              ))}
            </div>
            <button
              className="btn ghost small"
              type="button"
              onClick={() => setSpecs((current) => [...current, { kAr: "", vAr: "", kEn: "", vEn: "" }])}
            >
              + إضافة مواصفة
            </button>
          </div>
        </>
      ) : null}

      <div className="admin-row">
        <button className="btn" type="submit">
          حفظ
        </button>
        <button className="btn ghost" type="button" onClick={onCancel}>
          إلغاء
        </button>
        <span className="muted small">
          بعد الحفظ اضغط «حفظ ونشر» فوق عشان يظهر في المتجر، أو «معاينة» لتشوفه قبل النشر.
        </span>
      </div>
    </form>
  );
}

function KeyForm({
  db,
  fields,
  initial,
  onSave,
  showToast,
  title,
}: {
  db: StoreData;
  fields: FieldDef[];
  initial: Record<string, unknown>;
  onSave: (values: Record<string, unknown>) => void;
  showToast: (message: string, error?: boolean) => void;
  title: string;
}) {
  const [values, setValues] = useState<Record<string, FieldValue>>(() =>
    Object.fromEntries(
      fields.map((field) => [field.key, displayValue(field, field.get ? field.get(initial) : initial[field.key])]),
    ),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const converted: Record<string, unknown> = {};
    for (const field of fields) {
      converted[field.key] = convertedValue(field, values[field.key]);
      if (field.required && (converted[field.key] === "" || converted[field.key] === 0)) {
        showToast(`حقل مطلوب ناقص: ${field.label}`, true);
        return;
      }
      if (field.type === "number" && (field.min !== undefined || field.max !== undefined)) {
        const num = Number(converted[field.key]);
        if (!Number.isInteger(num) || num < (field.min ?? -Infinity) || num > (field.max ?? Infinity)) {
          showToast(
            field.max !== undefined
              ? `رقم غير صحيح في «${field.label}»: اكتب عددًا صحيحًا من ${field.min} إلى ${field.max}`
              : `رقم غير صحيح في «${field.label}»: اكتب عددًا صحيحًا لا يقل عن ${field.min}`,
            true,
          );
          return;
        }
      }
    }
    onSave(converted);
  };

  return (
    <form className="panel" onSubmit={submit}>
      <h2 style={{ marginBottom: 18 }}>{title}</h2>
      <div className="admin-grid">
        {fields.map((field) => (
          <AdminField
            key={field.key}
            db={db}
            field={field}
            value={values[field.key]}
            showToast={showToast}
            onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
          />
        ))}
      </div>
      <div className="admin-row">
        <button className="btn" type="submit">
          حفظ
        </button>
        <span className="muted small">بعد الحفظ اضغط «حفظ ونشر» فوق.</span>
      </div>
    </form>
  );
}

function PolicyForm({
  db,
  onSave,
  policy,
  policyKey,
  showToast,
}: {
  db: StoreData;
  onSave: (db: StoreData) => void;
  policy: StoreData["policies"][string];
  policyKey: string;
  showToast: (message: string, error?: boolean) => void;
}) {
  const fields: FieldDef[] = [
    { key: "titleAr", label: "العنوان (عربي، اختياري، سيبه فاضي للإخفاء)" },
    { key: "titleEn", label: "العنوان (إنجليزي، اختياري، سيبه فاضي للإخفاء)", dir: "ltr" },
    { key: "bodyAr", label: "النص (عربي)", type: "textarea", rows: 4 },
    { key: "bodyEn", label: "النص (إنجليزي)", type: "textarea", rows: 4 },
  ];
  const [values, setValues] = useState<Record<string, FieldValue>>(() =>
    Object.fromEntries(fields.map((field) => [field.key, displayValue(field, policy[field.key])])),
  );

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        const next = cloneStore(db);
        for (const field of fields) {
          next.policies[policyKey][field.key] = String(values[field.key] ?? "").trim();
        }
        onSave(next);
      }}
    >
      <h2 style={{ marginBottom: 16 }}>
        {policy.titleAr} — {policy.titleEn}
      </h2>
      <div className="admin-grid">
        {fields.map((field) => (
          <AdminField
            key={field.key}
            db={db}
            field={field}
            value={values[field.key]}
            showToast={showToast}
            onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
          />
        ))}
      </div>
      <div className="admin-row">
        <button className="btn" type="submit">
          حفظ
        </button>
      </div>
    </form>
  );
}

function OrdersTab({ showToast }: { showToast: (message: string, error?: boolean) => void }) {
  const localOrders = useLocalStorageJSON<LocalOrder[]>("az_orders", []);
  const [remoteOrders, setRemoteOrders] = useState<SupabaseOrder[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    fetchSupabaseOrders()
      .then((orders) => {
        if (!cancelled) setRemoteOrders(orders);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeStatus = async (order: SupabaseOrder, status: OrderStatus) => {
    const previous = remoteOrders;
    setRemoteOrders((current) =>
      current.map((item) => (item.id === order.id ? { ...item, status } : item)),
    );
    try {
      await updateSupabaseOrderStatus(order.id, status);
      showToast("اتحدثت حالة الطلب ✓");
    } catch (error) {
      setRemoteOrders(previous);
      showToast(
        `تعذر تحديث حالة الطلب: ${error instanceof Error ? error.message : String(error)}`,
        true,
      );
    }
  };

  if (isSupabaseConfigured) {
    return (
      <div className="panel">
        <h2>طلبات Supabase ({remoteOrders.length})</h2>
        {loading ? <p className="muted" style={{ marginTop: 10 }}>جارٍ تحميل الطلبات…</p> : null}
        {loadError ? (
          <p className="muted" style={{ marginTop: 10 }}>
            تعذر تحميل الطلبات: {loadError}
          </p>
        ) : null}
        {!loading && !loadError && !remoteOrders.length ? (
          <p className="muted" style={{ marginTop: 10 }}>
            مفيش طلبات مسجلة في Supabase لسه. الطلبات الجديدة من صفحة إتمام الطلب هتظهر هنا، وبرضه
            هتتبعت واتساب.
          </p>
        ) : null}
        {remoteOrders.length ? (
          <table>
            <thead>
              <tr>
                <th>رقم الطلب</th>
                <th>العميل</th>
                <th>الموبايل</th>
                <th>المحافظة</th>
                <th>الإجمالي</th>
                <th>الحالة</th>
                <th>التاريخ</th>
              </tr>
            </thead>
            <tbody>
              {remoteOrders.map((order) => (
                <tr key={order.id}>
                  <td>{order.order_no}</td>
                  <td>{order.customer_name}</td>
                  <td dir="ltr">{order.phone}</td>
                  <td>{order.governorate}</td>
                  <td>
                    {Number(order.total).toLocaleString("ar-EG")} {order.currency}
                  </td>
                  <td>
                    <select
                      value={order.status}
                      onChange={(event) => changeStatus(order, event.target.value as OrderStatus)}
                      aria-label="حالة الطلب"
                    >
                      <option value="new">جديد</option>
                      <option value="confirmed">تم التأكيد</option>
                      <option value="shipped">تم الشحن</option>
                      <option value="delivered">تم التسليم</option>
                      <option value="cancelled">ملغي</option>
                    </select>
                  </td>
                  <td>{new Date(order.created_at).toLocaleString("ar-EG")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    );
  }

  if (!localOrders.length) {
    return (
      <div className="panel">
        <h2>الطلبات المحلية</h2>
        <p className="muted" style={{ marginTop: 10 }}>
          مفيش طلبات محفوظة على الجهاز ده لسه. فعّل Supabase عشان الطلبات تتسجل في قاعدة البيانات
          وتظهر هنا من أي جهاز.
        </p>
      </div>
    );
  }

  return (
    <div className="panel">
      <h2>الطلبات المحلية ({localOrders.length})</h2>
      <table>
        <thead>
          <tr>
            <th>رقم الطلب</th>
            <th>العميل</th>
            <th>الموبايل</th>
            <th>المحافظة</th>
            <th>الإجمالي</th>
            <th>التاريخ</th>
          </tr>
        </thead>
        <tbody>
          {localOrders
            .slice()
            .reverse()
            .map((order) => (
              <tr key={`${order.orderNo}-${order.at}`}>
                <td>{order.orderNo}</td>
                <td>{order.name}</td>
                <td dir="ltr">{order.phone}</td>
                <td>{order.gov}</td>
                <td>{order.total}</td>
                <td>{new Date(order.at).toLocaleString("ar-EG")}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}


function NewsletterTab() {
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    fetchNewsletterSubscribers()
      .then((rows) => {
        if (!cancelled) setSubscribers(rows);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="panel">
      <h2>مشتركو النشرة البريدية ({subscribers.length})</h2>
      <p className="muted" style={{ marginTop: 10 }}>
        دول العملاء اللي سجلوا إيميلهم في قسم «خليك في الزون» في الموقع. تقدر تستخدم الإيميلات
        دي بعدين في إرسال العروض والمنتجات الجديدة.
      </p>
      {!isSupabaseConfigured ? (
        <p className="muted" style={{ marginTop: 10 }}>
          Supabase غير مفعّل، فالمشتركين مش هيتسجلوا في قاعدة البيانات.
        </p>
      ) : null}
      {loading ? <p className="muted" style={{ marginTop: 10 }}>جارٍ تحميل المشتركين…</p> : null}
      {loadError ? (
        <p className="muted" style={{ marginTop: 10 }}>تعذر تحميل المشتركين: {loadError}</p>
      ) : null}
      {!loading && !loadError && isSupabaseConfigured && !subscribers.length ? (
        <p className="muted" style={{ marginTop: 10 }}>
          مفيش مشتركين لسه. أول ما عميل يسجل إيميله في قسم «خليك في الزون» هيظهر هنا.
        </p>
      ) : null}
      {subscribers.length ? (
        <table>
          <thead>
            <tr>
              <th>الإيميل</th>
              <th>تاريخ الاشتراك</th>
            </tr>
          </thead>
          <tbody>
            {subscribers.map((subscriber) => (
              <tr key={subscriber.id}>
                <td dir="ltr">{subscriber.email}</td>
                <td>{new Date(subscriber.created_at).toLocaleString("ar-EG")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
