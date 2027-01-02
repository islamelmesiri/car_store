"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { flyToTarget, popElement } from "@/lib/fly-animation";
import {
  assetPath,
  discount,
  normalizeSearch,
  productFitsCar,
  productMatchesQuery,
  queryAlternatives,
  routePath,
} from "@/lib/store-data";
import { brandLogo } from "@/lib/brand-logos";
import type { Banner, Brand, Faq, Fitment, Product, Review, TrustItem } from "@/types/store";
import { useStore } from "./store-provider";

const asRecord = (value: unknown) => value as Record<string, unknown>;

/**
 * Join the last two words with a non-breaking space. This only ever
 * changes a break that would strand one orphan word on the final line
 * (Eslam's rule: fix the single orphan, leave multi-word breaks as
 * they are), in Arabic and English alike.
 */
export function noWidow(text: string): string {
  const trimmed = text.trim();
  const lastSpace = trimmed.lastIndexOf(" ");
  if (lastSpace <= 0) return trimmed;
  return `${trimmed.slice(0, lastSpace)}\u00A0${trimmed.slice(lastSpace + 1)}`;
}

export const PRODUCT_IMAGE_FALLBACK = "/assets/logo/logo-transparent-256.webp";

/**
 * Product image with a branded fallback (audit م17): a missing or
 * broken image URL shows the AUTO ZONE mark instead of a broken-image
 * icon — in Quick View, search, cart, cards, and the product page.
 */
export function ProductImage({
  src,
  alt,
  className,
  loading,
}: {
  src: string | undefined | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
}) {
  const [failedSrc, setFailedSrc] = useState("");
  const resolved = assetPath(src);
  const shown = !resolved || failedSrc === resolved ? PRODUCT_IMAGE_FALLBACK : resolved;
  return (
    // Plain img preserves admin-uploaded data URLs and the original crop exactly.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={shown}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => {
        if (shown !== PRODUCT_IMAGE_FALLBACK) setFailedSrc(resolved);
      }}
    />
  );
}

export function StockLabel({ product }: { product: Product }) {
  const { t } = useStore();
  if (product.stock <= 0) return <span className="stock out">{t("outOfStock")}</span>;
  if (product.stock <= 5) return <span className="stock low">{t("lowStock", { n: product.stock })}</span>;
  return <span className="stock ok">{t("inStock")}</span>;
}

export function CompactStockLabel({ product }: { product: Product }) {
  const { t } = useStore();
  if (product.stock <= 0) return <span className="stock out">{t("outOfStock")}</span>;
  if (product.stock <= 5) return <span className="stock low">{t("lowStock", { n: product.stock })}</span>;
  return null;
}

/** Stock status pill that sits opposite the discount badge on product imagery. */
export function StockPill({ product }: { product: Product }) {
  const { t } = useStore();
  const state = product.stock <= 0 ? "out" : product.stock <= 5 ? "low" : "in";
  const label =
    state === "out"
      ? t("outOfStock")
      : state === "low"
        ? t("lowStock", { n: product.stock })
        : t("inStock");
  return (
    <span className={`stock-pill ${state}`}>
      <span className="stock-pill-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

export function CompactFitChip({ product }: { product: Product }) {
  const { fitment, t } = useStore();
  if (!fitment.brand) return null;
  const ok = productFitsCar(product, fitment);
  return (
    <span className={`fit-chip ${ok ? "ok" : "warn"}`}>
      {ok ? t("fitsYourCarShort") : t("mayNotFitShort")}
    </span>
  );
}

export function FavoriteButton({ product, className = "" }: { product: Product; className?: string }) {
  const { isFavorite, t, toggleFavorite } = useStore();
  const active = isFavorite(product.id);
  return (
    <button
      type="button"
      className={`fav-btn ${active ? "on" : ""} ${className}`}
      aria-label={active ? t("removeFavorite") : t("addFavorite")}
      aria-pressed={active}
      onClick={(event) => {
        event.preventDefault();
        const adding = !active;
        toggleFavorite(product.id);
        if (adding) {
          popElement(event.currentTarget);
          flyToTarget({ kind: "favorites", source: event.currentTarget });
        }
      }}
    >
      <svg viewBox="0 0 24 24" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20.5 4.7 13.2a4.9 4.9 0 0 1 0-7 4.8 4.8 0 0 1 6.8 0l.5.6.5-.6a4.8 4.8 0 0 1 6.8 0 4.9 4.9 0 0 1 0 7Z" />
      </svg>
    </button>
  );
}

type ProductDisplayParts = {
  title: string;
  detail: string;
  car: string;
};

function cleanCarLabel(value: string) {
  return value
    .trim()
    .replace(/\bMercedes-Benz\b/gi, "Mercedes")
    .replace(/^(\S+)\s+\1(?=\s|$)/i, "$1")
    .replace(/\s+/g, " ");
}

function stripCollectionWords(value: string, isAr: boolean) {
  const phrases = isAr
    ? [
        "دواسات أرضية", "دواسات شنطة", "أغطية سيارات", "جرابات مفاتيح",
        "دواسات تابلوه", "أغطية دركسيون", "جراب مفتاح", "غطاء ريموت",
        "غطاء عربية", "دواسة شنطة", "دواسات", "دواسة", "شماسات", "شماسة",
        "إكسسوارات",
      ]
    : [
        "Sahler Turkish Floor Mats", "Custom TPE Floor Mats", "TPE Floor Mats",
        "Metal Smart Key Cover", "Steering Wheel Covers", "Steering Wheel Cover",
        "Dashboard Mats", "Dashboard Mat", "Dashboard Cover", "Floor Mats",
        "Floor Mat", "Trunk Mats", "Trunk Mat", "Car Covers", "Car Cover",
        "Key Covers", "Key Cover", "Key Shell", "Key Case", "Sunshades",
        "Sunshade", "Accessories",
      ];
  let title = value.trim();
  for (const phrase of phrases) {
    title = isAr
      ? title.split(phrase).join(" ")
      : title.replace(new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  }
  return title.replace(/\s+/g, " ").replace(/^[-–—\s]+|[-–—\s]+$/g, "").trim();
}

/**
 * Display-only hierarchy for cards, Quick View and the product page. The
 * stored product name remains untouched for admin, search and SEO: the main
 * collection becomes a quiet eyebrow, the product type stays a clear title,
 * important
 * fitment detail sits beside it, and the car gets its own icon line.
 */
function productDisplayParts(product: Product, name: string, isAr: boolean): ProductDisplayParts {
  const segments = name.split(" — ").map((part) => part.trim()).filter(Boolean);
  const first = segments[0] || name;
  const rest = segments.slice(1);
  let title = "";
  let detail = "";
  let car = "";

  if (product.subcategory === "sahler-turkish-floor-mats" && /sahler|ساهلر/i.test(first)) {
    title = isAr ? "ساهلر تركي" : "Sahler Turkish";
    car = rest.join(" — ");
  } else if (product.subcategory === "tpe-custom-floor-mats" && /tpe/i.test(first)) {
    title = isAr ? "TPE متخصصة" : "Custom TPE";
    car = rest.join(" — ");
  } else if (product.subcategory === "tpe-7-seat-floor-mats" && /tpe/i.test(first)) {
    title = "TPE";
    detail = isAr ? "7 مقاعد" : "7 Seats";
    car = rest.filter((part) => !/7\s*seats|سبعة مقاعد|7\s*مقاعد/i.test(part)).join(" — ");
  } else if (product.category === "trunk-mats" && /custom trunk|دواسة شنطة/i.test(first)) {
    title = isAr ? "على المقاس" : "Custom Fit";
    car = rest.join(" — ");
  } else if (product.category === "car-covers" && /all-weather|لكل الفصول/i.test(first)) {
    title = isAr ? "لكل الفصول" : "All-Weather";
    car = rest.join(" — ");
  } else if (product.category === "key-covers" && /metal smart key|جراب مفتاح معدني/i.test(first)) {
    title = isAr ? "معدني ذكي" : "Metal Smart Key";
    if (rest.length >= 2) {
      detail = rest[rest.length - 1];
      const middle = rest.slice(0, -1).join(" — ");
      if (!/^(smart key|مفتاح ذكي)$/i.test(middle)) {
        car = middle.replace(/\s*smart key$/i, "").replace(/\s*مفتاح ذكي$/i, "");
      }
    } else if (rest.length === 1) {
      if (/button|زر|oval|diamond|slim|rectangular|بيضاوي|معين|رفيع|مستطيل/i.test(rest[0])) detail = rest[0];
      else car = rest[0].replace(/\s*smart key$/i, "").replace(/\s*مفتاح ذكي$/i, "");
    }
  } else {
    title = stripCollectionWords(first, isAr) || first;
    if (rest.length) {
      if (["floor-mats", "trunk-mats", "car-covers"].includes(product.category)) car = rest.join(" — ");
      else detail = rest.join(" — ");
    }
  }

  return { title: title || first, detail: detail.trim(), car: cleanCarLabel(car) };
}

function CarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 16 6.5 9.5A2 2 0 0 1 8.4 8h7.2a2 2 0 0 1 1.9 1.5L19 16"/><path d="M4 16h16v3h-2.5v-1.5h-11V19H4z"/><circle cx="7.5" cy="13.5" r=".6" fill="currentColor"/><circle cx="16.5" cy="13.5" r=".6" fill="currentColor"/></svg>
  );
}

export function ProductDisplayHeading({
  product,
  href,
  reserveCarLine = false,
  headingLevel = 3,
  className = "",
}: {
  product: Product;
  href?: string;
  reserveCarLine?: boolean;
  headingLevel?: 1 | 3;
  className?: string;
}) {
  const { L, categoryName, isAr } = useStore();
  const name = L(asRecord(product), "name");
  const parts = productDisplayParts(product, name, isAr);
  const title = (
    <>
      <span className="product-title-main" dir="auto">{parts.title}</span>
      {parts.detail ? (
        <span className="product-title-detail" dir="auto">
          <span aria-hidden="true">·</span>
          {parts.detail}
        </span>
      ) : null}
    </>
  );

  const Heading = headingLevel === 1 ? "h1" : "h3";

  return (
    <div className={`product-heading ${className}`.trim()}>
      <span className="product-eyebrow">{categoryName(product.category)}</span>
      <Heading aria-label={headingLevel === 1 ? name : undefined}>
        {href ? <Link href={href} aria-label={name}>{title}</Link> : title}
      </Heading>
      {parts.car ? (
        <p className="card-fit product-car">
          <CarIcon />
          <span dir="auto">{parts.car}</span>
        </p>
      ) : reserveCarLine ? (
        <p className="card-fit product-car product-car-empty" aria-hidden="true"><span /></p>
      ) : null}
    </div>
  );
}

export function QuickViewModal() {
  const { L, addToCart, money, quickView, setQuickView, t } = useStore();
  const [optionState, setOptionState] = useState<{ productId: string; option: string; error: boolean }>({
    productId: "",
    option: "",
    error: false,
  });
  if (!quickView) return null;
  const option =
    optionState.productId === quickView.id
      ? optionState.option
      : (quickView.options?.length || 0) === 1
        ? quickView.options[0]
        : "";
  const optionError = optionState.productId === quickView.id && optionState.error;
  const setOption = (value: string) =>
    setOptionState({ productId: quickView.id, option: value, error: false });
  const setOptionError = (value: boolean) =>
    setOptionState({ productId: quickView.id, option, error: value });
  const product = quickView;
  const name = L(asRecord(product), "name");
  const needsOption = (product.options?.length || 0) > 1 && !option;
  return (
    <div className="qv-overlay" onClick={() => setQuickView(null)}>
      <div className="qv" role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn qv-close" onClick={() => setQuickView(null)} aria-label={t("close")}>✕</button>
        <div className="qv-img">
          <ProductImage src={product.images[0]} alt={name} />
        </div>
        <div className="qv-body">
          <ProductDisplayHeading product={product} />
          <div className="price">
            <span className="price-current">{money(product.price)}</span>
            {product.compareAt > product.price ? <s className="price-old">{money(product.compareAt)}</s> : null}
            {discount(product) ? <span className="price-discount">-{discount(product)}%</span> : null}
          </div>
          <div className="card-meta"><StockLabel product={product} /><CompactFitChip product={product} /></div>
          <p className="muted qv-desc">{L(asRecord(product), "desc")}</p>
          {product.options?.length ? (
            <>
              <h4 className="opt-title">{t("option")}</h4>
              <div className={`opts ${optionError ? "opts-error" : ""}`}>
                {product.options.map((item) => (
                  <button key={item} type="button" className={`opt ${item === option ? "on" : ""}`}
                    aria-pressed={item === option}
                    onClick={() => { setOption(item); setOptionError(false); }}>
                    {item}
                  </button>
                ))}
              </div>
              {optionError ? <div className="err" style={{ display: "block" }}>{t("chooseOption")}</div> : null}
            </>
          ) : null}
          <div className="qv-actions">
            <button className="btn" disabled={product.stock <= 0} onClick={(event) => {
              if (needsOption) { setOptionError(true); return; }
              const source = event.currentTarget;
              if (addToCart(product.id, 1, option, false)) {
                flyToTarget({
                  kind: "cart",
                  source,
                  imageSrc: assetPath(product.images[0]),
                });
                // Close QV so the flight/badge are visible; cart stays closed.
                window.setTimeout(() => setQuickView(null), 120);
              }
            }}>
              {product.stock <= 0 ? t("soldOut") : t("addToCart")}
            </button>
            <FavoriteButton product={product} className="qv-fav" />
          </div>
          <Link className="btn ghost block" href={`/products/${product.slug}`} onClick={() => setQuickView(null)}>
            {t("viewProduct")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { L, addToCart, money, setQuickView, store, t } = useStore();
  const imageSrc = assetPath(product.images[0]) || PRODUCT_IMAGE_FALLBACK;
  const off = discount(product);
  const name = L(asRecord(product), "name");

  return (
    <article className="card">
      <div className="imgwrap">
        <FavoriteButton product={product} className="card-fav" />
        <button
          type="button"
          className="qv-btn"
          onClick={() => setQuickView(product)}
          aria-label={t("quickView")}
          title={t("quickView")}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="3"/></svg>
        </button>
        <Link className="imgwrap-link" href={`/products/${product.slug}`} aria-label={name}>
        {off ? <span className="badge">-{off}%</span> : null}
        <StockPill product={product} />
        <ProductImage src={product.images[0]} alt={name} loading="lazy" />
        </Link>
      </div>
      <div className="body">
        <ProductDisplayHeading product={product} href={`/products/${product.slug}`} reserveCarLine />
        <div className="price">
          <span className="price-current">{money(product.price)}</span>
          {product.compareAt > product.price ? <s className="price-old">{money(product.compareAt)}</s> : null}
        </div>
        <p className="card-cod">
          {t("codCard")}
          {store.settings.freeShippingOver > 0 ? (
            <>
              <span aria-hidden="true"> · </span>
              {t("freeShipOver", { x: money(store.settings.freeShippingOver) })}
            </>
          ) : null}
        </p>
        <div className="card-meta"><CompactFitChip product={product} /></div>
        <button
          className="btn add"
          disabled={product.stock <= 0}
          aria-label={`${t("addToCart")}: ${name}`}
          onClick={(event) => {
            if ((product.options?.length || 0) > 1) {
              setQuickView(product);
              return;
            }
            const source = event.currentTarget;
            if (addToCart(product.id, 1, product.options?.[0] || "", false)) {
              flyToTarget({
                kind: "cart",
                source,
                imageSrc: imageSrc,
              });
            }
          }}
        >
          {product.stock <= 0 ? t("soldOut") : t("addToCart")}
        </button>
      </div>
    </article>
  );
}


type SearchSuggestion =
  | { kind: "product"; product: Product }
  | { kind: "term"; label: string; hint: string };

/**
 * One search box for the header, shop, collections, offers and brand pages.
 * Suggestions only come from the visible products in the current scope, so a
 * collection/brand/car filter never suggests something the list would hide.
 */
export function ProductSearch({
  value,
  onChange,
  placeholder,
  scopeProducts,
  scopeLabel,
  className = "",
  inputRef,
  onApplyQuery,
  onNavigate,
  autoOpen = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  scopeProducts?: Product[];
  scopeLabel?: string;
  className?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Global search: applying a term navigates to results instead of filtering in place. */
  onApplyQuery?: (query: string) => void;
  onNavigate?: () => void;
  autoOpen?: boolean;
}) {
  const { L, brands, categoryName, fitment, isAr, money, products, t } = useStore();
  const router = useRouter();
  const [open, setOpen] = useState(autoOpen);
  const [active, setActive] = useState(-1);
  const localRef = useRef<HTMLInputElement>(null);
  const listId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const scope = useMemo(
    () => (scopeProducts || products).filter((product) => !product.hidden),
    [products, scopeProducts],
  );
  const query = value.trim();
  const normalizedQuery = normalizeSearch(query);

  const terms = useMemo(() => {
    const counts = new Map<string, { label: string; hint: string; count: number }>();
    const add = (label: string, hint: string, weight = 1) => {
      const clean = label.trim();
      if (!clean) return;
      const key = normalizeSearch(clean);
      const current = counts.get(key);
      counts.set(key, { label: clean, hint, count: (current?.count || 0) + weight });
    };
    for (const product of scope) {
      add(categoryName(product.category), isAr ? "تصنيف" : "Collection", 3);
      if (product.subcategory) add(categoryName(product.subcategory), isAr ? "نوع منتج" : "Product type", 2);
      const entries = product.fitment?.entries || [];
      const brandSlugs = entries.length
        ? entries.map((entry) => entry.brand)
        : (product.fitment?.brands || []).filter((brand) => brand !== "all");
      for (const slug of brandSlugs) {
        const brand = brands.find((item) => item.slug === slug);
        if (brand) add(L(asRecord(brand), "name"), isAr ? "ماركة" : "Brand");
      }
      const models = entries.length
        ? entries.flatMap((entry) => entry.models || [])
        : product.fitment?.models || [];
      for (const model of models) add(model, isAr ? "موديل" : "Model");
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [L, brands, categoryName, isAr, scope]);

  const suggestions = useMemo<SearchSuggestion[]>(() => {
    if (!normalizedQuery) return [];
    const score = (product: Product) => {
      const names = [product.name, product.nameAr].map(normalizeSearch);
      let valueScore = 0;
      if (names.some((name) => name.startsWith(normalizedQuery))) valueScore += 40;
      if (names.some((name) => name.includes(normalizedQuery))) valueScore += 25;
      if (fitment.brand && productFitsCar(product, fitment)) valueScore += 12;
      if (product.bestSeller) valueScore += 4;
      return valueScore;
    };
    const matchedProducts = scope
      .filter((product) =>
        productMatchesQuery(
          product,
          query,
          `${categoryName(product.category)} ${categoryName(product.subcategory || product.category)}`,
        ),
      )
      .sort((a, b) => score(b) - score(a) || (a.order || 0) - (b.order || 0))
      .slice(0, 5)
      .map((product) => ({ kind: "product", product }) as SearchSuggestion);
    const matchedTerms = terms
      .filter((term) => {
        const normalized = normalizeSearch(term.label);
        if (normalized === normalizedQuery) return false;
        // Colloquial synonyms count too: typing كفر suggests جراب terms.
        return normalizedQuery
          .split(" ")
          .every((word) =>
            queryAlternatives(word).some((alternative) => normalized.includes(alternative)),
          );
      })
      .slice(0, 3)
      .map((term) => ({ kind: "term", label: term.label, hint: term.hint }) as SearchSuggestion);
    return [...matchedProducts, ...matchedTerms];
  }, [categoryName, fitment, normalizedQuery, query, scope, terms]);

  const popular = useMemo(() => terms.slice(0, 6), [terms]);
  const showPanel = open && (normalizedQuery ? true : popular.length > 0);

  const applyTerm = (term: string) => {
    setOpen(false);
    setActive(-1);
    if (onApplyQuery) onApplyQuery(term);
    else onChange(term);
  };

  const choose = (suggestion: SearchSuggestion) => {
    if (suggestion.kind === "term") {
      applyTerm(suggestion.label);
      return;
    }
    setOpen(false);
    onNavigate?.();
    router.push(`/products/${suggestion.product.slug}`);
  };

  return (
    <div
      className="product-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
          setActive(-1);
        }
      }}
    >
      <input
        ref={inputRef || localRef}
        className={className}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && suggestions.length) {
            event.preventDefault();
            setOpen(true);
            setActive((current) => (current + 1) % suggestions.length);
          } else if (event.key === "ArrowUp" && suggestions.length) {
            event.preventDefault();
            setOpen(true);
            setActive((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
          } else if (event.key === "Enter" && open && active >= 0 && suggestions[active]) {
            event.preventDefault();
            choose(suggestions[active]);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            setActive(-1);
          }
        }}
        aria-label={t("search")}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
      />
      {value ? (
        <button
          type="button"
          className="search-clear"
          aria-label={t("clearSearch")}
          onMouseDown={(event) => event.preventDefault()}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange("");
            setActive(-1);
            setOpen(true);
            (inputRef || localRef).current?.focus();
          }}
        >
          ✕
        </button>
      ) : null}
      {showPanel ? (
        <div className="search-overlay" id={listId} role="listbox" aria-label={t("searchSuggestions")}>
          {scopeLabel ? <p className="search-scope">{scopeLabel}</p> : null}
          {!normalizedQuery ? (
            <>
              <p className="search-popular-title">{t("popularSearches")}</p>
              <div className="search-popular">
                {popular.map((term) => (
                  <button
                    key={term.label}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applyTerm(term.label)}
                  >
                    {term.label}
                  </button>
                ))}
              </div>
            </>
          ) : suggestions.length ? (
            suggestions.map((suggestion, index) =>
              suggestion.kind === "product" ? (
                <Link
                  key={suggestion.product.id}
                  id={`${listId}-${index}`}
                  href={`/products/${suggestion.product.slug}`}
                  role="option"
                  aria-selected={index === active}
                  className={`search-result ${index === active ? "on" : ""}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => {
                    setOpen(false);
                    onNavigate?.();
                  }}
                >
                  <ProductImage src={suggestion.product.images[0]} alt="" loading="lazy" />
                  <span className="suggest-name">
                    <small>{categoryName(suggestion.product.category)}</small>
                    {L(asRecord(suggestion.product), "name")}
                  </span>
                  <b>{money(suggestion.product.price)}</b>
                </Link>
              ) : (
                <button
                  key={`term-${suggestion.label}`}
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  className={`search-term ${index === active ? "on" : ""}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => applyTerm(suggestion.label)}
                >
                  <span aria-hidden="true">⌕</span>
                  <span className="suggest-name">
                    {suggestion.label}
                    <small>{suggestion.hint}</small>
                  </span>
                </button>
              ),
            )
          ) : (
            <div className="search-no-results">
              <p>{t("searchNoResults")}</p>
              <small>{t("searchTryAnother")}</small>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange("");
                  setActive(-1);
                  (inputRef || localRef).current?.focus();
                }}
              >
                {t("clearSearch")}
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid g-products">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  ctaHref,
  ctaText,
  onCta,
}: {
  title: string;
  hint?: string;
  ctaHref?: string;
  ctaText: string;
  onCta?: () => void;
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {hint ? <p className="muted">{hint}</p> : null}
      <br />
      {onCta ? (
        <button className="btn" onClick={onCta}>
          {ctaText}
        </button>
      ) : (
        <Link className="btn" href={ctaHref || "/shop"}>
          {ctaText}
        </Link>
      )}
    </div>
  );
}

export function Slider({
  id,
  className = "",
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  const { isAr, t } = useStore();
  const wrapRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  const [active, setActive] = useState(0);
  const paused = useRef(false);

  const reducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const slideBy = (direction: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({
      left: direction * (isAr ? -1 : 1) * track.clientWidth * 0.85,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  };

  const slideTo = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({
      left: (isAr ? -1 : 1) * index * track.clientWidth,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  };

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      setPages(Math.max(1, Math.round(track.scrollWidth / Math.max(track.clientWidth, 1))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [children]);

  useEffect(() => {
    if (id !== "reviews" || pages <= 1 || reducedMotion()) return;
    const timer = window.setInterval(() => {
      const track = trackRef.current;
      if (!track || paused.current || document.hidden) return;
      const max = track.scrollWidth - track.clientWidth;
      if (Math.abs(track.scrollLeft) >= max - 8) track.scrollTo({ left: 0, behavior: "smooth" });
      else slideBy(1);
    }, 4500);
    return () => window.clearInterval(timer);
    // slideBy intentionally reads the latest direction from render scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isAr, pages]);

  return (
    <div
      className={`slider ${className}`}
      data-slider={id}
      ref={wrapRef}
      onPointerEnter={() => {
        paused.current = true;
      }}
      onPointerLeave={() => {
        paused.current = false;
      }}
      onTouchStart={() => {
        paused.current = true;
      }}
      onFocus={() => {
        paused.current = true;
      }}
      onBlur={() => {
        paused.current = false;
      }}
    >
      <button className="slider-arrow prev" onClick={() => slideBy(-1)} aria-label={t("prev")}>
        ‹
      </button>
      <div
        className="slider-track"
        ref={trackRef}
        onScroll={(event) => {
          const track = event.currentTarget;
          const index = Math.min(
            pages - 1,
            Math.round(Math.abs(track.scrollLeft) / Math.max(track.clientWidth, 1)),
          );
          setActive(index);
        }}
      >
        {children}
      </div>
      <button className="slider-arrow next" onClick={() => slideBy(1)} aria-label={t("next")}>
        ›
      </button>
      <div className="slider-dots">
        {Array.from({ length: pages }, (_, index) => (
          <button
            key={index}
            className={`dot ${index === active ? "on" : ""}`}
            aria-label={String(index + 1)}
            onClick={() => slideTo(index)}
          />
        ))}
      </div>
    </div>
  );
}

export function FitmentBar({
  initialBrand = "",
  mode = "navigate",
  onApply,
  compact = false,
}: {
  /** Brand page slug: the bar must open with this brand already selected. */
  initialBrand?: string;
  /** navigate: go to the brand page. filter: stay and filter in place. */
  mode?: "navigate" | "filter";
  onApply?: (car: Fitment) => void;
  /** Compact in-page filter for product listing pages (no outer wrap). */
  compact?: boolean;
}) {
  const { fitment } = useStore();
  const seed: Fitment = initialBrand
    ? {
        brand: initialBrand,
        model: fitment.brand === initialBrand ? fitment.model || "" : "",
        year: fitment.brand === initialBrand ? fitment.year || "" : "",
      }
    : fitment;
  return (
    <FitmentBarInner
      key={`${initialBrand}|${seed.brand || ""}|${seed.model || ""}|${seed.year || ""}`}
      seed={seed}
      mode={mode}
      onApply={onApply}
      compact={compact}
    />
  );
}

function FitmentBarInner({
  seed,
  mode,
  onApply,
  compact = false,
}: {
  seed: Fitment;
  mode: "navigate" | "filter";
  onApply?: (car: Fitment) => void;
  compact?: boolean;
}) {
  const { L, brandBySlug, brands, setFitment, t } = useStore();
  const router = useRouter();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [brand, setBrand] = useState(seed.brand || "");
  const [model, setModel] = useState(seed.model || "");
  const [year, setYear] = useState(seed.year || "");
  const years = useMemo(() => Array.from({ length: 17 }, (_, index) => 2026 - index), []);
  const selectedBrand = brandBySlug(brand);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const car = { brand, model, year };
    setFitment(car);
    if (mode === "filter" && onApply) {
      onApply(car);
      return;
    }
    router.push(brand ? `/cars/${brand}` : "/shop");
  };

  const clear = () => {
    setBrand("");
    setModel("");
    setYear("");
    setFitment({});
    if (mode === "filter" && onApply) onApply({});
  };

  const form = (
    <form className={`fitment panel${compact ? " fitment-compact" : ""}`} onSubmit={submit}>
      <div className="fit-head">
        <h3 className="display">{t("fitTitle")}</h3>
        {brand || model || year ? (
          <button className="btn ghost small fit-clear" type="button" onClick={clear}>
            {t("clearCar")}
          </button>
        ) : null}
      </div>
      <div className="fit-grid">
        <div>
          <label htmlFor={`fit-brand-${uid}`}>{t("fitBrand")}</label>
          <select
            id={`fit-brand-${uid}`}
            value={brand}
            onChange={(event) => {
              setBrand(event.target.value);
              setModel("");
              setYear("");
            }}
          >
            <option value="">{t("choose")}</option>
            {brands.map((item) => (
              <option key={item.slug} value={item.slug}>
                {L(asRecord(item), "name")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`fit-model-${uid}`}>{t("fitModel")}</label>
          <select
            id={`fit-model-${uid}`}
            value={model}
            disabled={!brand}
            onChange={(event) => setModel(event.target.value)}
          >
            <option value="">{t("allModels")}</option>
            {(selectedBrand?.models || []).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`fit-year-${uid}`}>{t("fitYear")}</label>
          <select
            id={`fit-year-${uid}`}
            value={year}
            disabled={!brand}
            onChange={(event) => setYear(event.target.value)}
          >
            <option value="">{t("anyYear")}</option>
            {years.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <button className="btn fit-go" type="submit">
          {t("fitGo")}
        </button>
      </div>
    </form>
  );
  return compact ? form : <section className="wrap fitment-wrap">{form}</section>;
}

export function BrandCard({ brand }: { brand: Brand }) {
  const { L } = useStore();
  const [failed, setFailed] = useState(false);
  const name = L(asRecord(brand), "name");
  return (
    <Link className="brand-card" href={`/cars/${brand.slug}`} aria-label={name}>
      {brandLogo(brand) && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={assetPath(brandLogo(brand))}
          alt={`${name} logo`}
          loading="lazy"
          style={brandLogo(brand).includes("jsdelivr") ? { filter: "invert(1)" } : undefined}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="brand-fallback">{name}</span>
      )}
      <span className="brand-name">{name}</span>
    </Link>
  );
}

export function ReviewCard({ review }: { review: Review }) {
  const { isAr } = useStore();
  const [failed, setFailed] = useState(false);
  const image = assetPath(review.image);
  return (
    <article className="review-card">
      {image && !failed ? (
        <img
          className="review-img"
          src={image}
          alt={isAr ? "سكرين شوت رأي عميل" : "Customer review screenshot"}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="review-fallback" aria-hidden="true">💬</span>
      )}
    </article>
  );
}

/**
 * Customer reviews, editorial split: heading copy on one side, one large
 * featured WhatsApp screenshot in a refined frame, and a thumbnail strip
 * beside it (vertical on desktop, horizontal on tablet/mobile).
 * Screenshots only — no names, products, stars or captions are rendered,
 * whatever older data may still contain. Every published review stays
 * reachable through the thumbnails and arrows.
 */
export function ReviewsShowcase({
  reviews,
  eyebrow,
  title,
}: {
  reviews: Review[];
  eyebrow: string;
  title: string;
}) {
  const { isAr, t } = useStore();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const thumbsRef = useRef<HTMLDivElement>(null);
  const count = reviews.length;
  const index = count ? Math.min(active, count - 1) : 0;
  const current = reviews[index];
  const image = current ? assetPath(current.image) : "";

  const go = (next: number) => {
    if (!count) return;
    setActive(((next % count) + count) % count);
  };

  // Gentle auto-advance; pauses on hover/focus/touch and never runs
  // under prefers-reduced-motion.
  useEffect(() => {
    if (count <= 1 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setActive((value) => (value + 1) % count);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  // Keep the selected thumbnail visible by scrolling only its strip.
  // scrollIntoView would also scroll the page and yank shoppers down to
  // this section on load and on every auto-advance.
  useEffect(() => {
    const strip = thumbsRef.current;
    const thumb = strip?.children[index] as HTMLElement | undefined;
    if (!strip || !thumb) return;
    const stripRect = strip.getBoundingClientRect();
    const thumbRect = thumb.getBoundingClientRect();
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    if (strip.scrollWidth > strip.clientWidth) {
      strip.scrollTo({
        left:
          strip.scrollLeft +
          thumbRect.left -
          stripRect.left -
          (strip.clientWidth - thumbRect.width) / 2,
        behavior,
      });
    }
    if (strip.scrollHeight > strip.clientHeight) {
      strip.scrollTo({
        top:
          strip.scrollTop +
          thumbRect.top -
          stripRect.top -
          (strip.clientHeight - thumbRect.height) / 2,
        behavior,
      });
    }
  }, [index]);

  if (!current) return null;

  return (
    <div
      className="reviews-showcase"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="reviews-copy">
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        <p>
          {isAr
            ? "رسائل حقيقية من عملائنا على واتساب، زي ما وصلتنا بالظبط."
            : "Real WhatsApp messages from our customers, exactly as they reached us."}
        </p>
        {count > 1 ? (
          <div className="reviews-controls">
            <button
              type="button"
              className="reviews-arrow"
              onClick={() => go(index - 1)}
              aria-label={t("prev")}
            >
              {isAr ? "›" : "‹"}
            </button>
            <span className="reviews-counter" dir="ltr" aria-live="polite">
              {index + 1} / {count}
            </span>
            <button
              type="button"
              className="reviews-arrow"
              onClick={() => go(index + 1)}
              aria-label={t("next")}
            >
              {isAr ? "‹" : "›"}
            </button>
          </div>
        ) : null}
      </div>

      <figure className="reviews-stage" key={current.id}>
        {image && !failed[current.id] ? (
          <>
            {/* Ambient copy of the same screenshot fills the contain
                letterbox areas, so the frame never shows empty bars. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="reviews-stage-bg" src={image} alt="" aria-hidden="true" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="reviews-stage-img"
              src={image}
              alt={isAr ? "سكرين شوت رأي عميل" : "Customer review screenshot"}
              onError={() => setFailed((value) => ({ ...value, [current.id]: true }))}
            />
          </>
        ) : (
          <span className="review-fallback" aria-hidden="true">💬</span>
        )}
      </figure>

      {count > 1 ? (
        <div className="reviews-thumbs" ref={thumbsRef} role="tablist" aria-label={title}>
          {reviews.map((review, thumbIndex) => {
            const thumb = assetPath(review.image);
            return (
              <button
                key={review.id}
                type="button"
                role="tab"
                aria-selected={thumbIndex === index}
                aria-label={`${isAr ? "رأي" : "Review"} ${thumbIndex + 1}`}
                className={`reviews-thumb ${thumbIndex === index ? "on" : ""}`}
                onClick={() => go(thumbIndex)}
              >
                {thumb && !failed[review.id] ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="reviews-thumb-bg"
                      src={thumb}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="reviews-thumb-img"
                      src={thumb}
                      alt=""
                      loading="lazy"
                      onError={() =>
                        setFailed((value) => ({ ...value, [review.id]: true }))
                      }
                    />
                  </>
                ) : (
                  <span aria-hidden="true">💬</span>
                )}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function BannerSection({ banner }: { banner: Banner }) {
  const { L, isAr, waLink, whatsappReady } = useStore();
  const isWhatsApp = banner.link === "whatsapp";
  const href = isWhatsApp
    ? waLink(isAr ? "مرحباً AUTO ZONE" : "Hello AUTO ZONE")
    : routePath(banner.link);
  // The two original stock photos (yellow/white cars) are replaced by
  // AUTO ZONE identity banners, even when the live database still carries
  // the old Unsplash URLs. A genuinely custom admin image is respected.
  const isLegacyStock = /images\.unsplash\.com/.test(banner.image || "");
  const identity = isWhatsApp ? "help" : "offers";
  const desktopImage = isLegacyStock ? `assets/banners/${identity}.webp` : banner.image;
  const mobileImage = isLegacyStock ? `assets/banners/${identity}-mobile.webp` : "";
  return (
    <section className="wrap banner-wrap reveal">
      <div className={`promo promo-${identity}`}>
        <picture>
          {mobileImage ? <source media="(max-width: 640px)" srcSet={assetPath(mobileImage)} /> : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetPath(desktopImage)} alt="" loading="lazy" />
        </picture>
        <div className="promo-in">
          <span className="eyebrow">{L(asRecord(banner), "eyebrow")}</span>
          <h2>{L(asRecord(banner), "title")}</h2>
          {isWhatsApp && !whatsappReady ? null : isWhatsApp || /^https?:/.test(href) ? (
            <a className="btn" href={href} target="_blank" rel="noopener noreferrer">
              {L(asRecord(banner), "cta")}
            </a>
          ) : (
            <Link className="btn" href={href}>
              {L(asRecord(banner), "cta")}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

const TRUST_PANELS = [
  { key: "quality", titleKey: "trustQuality", image: "assets/trust/quality.webp", match: /quality|warranty|جودة|ضمان/i },
  { key: "delivery", titleKey: "trustDelivery", image: "assets/trust/delivery.webp", match: /delivery|cash|توصيل|استلام/i },
  { key: "returns", titleKey: "trustReturns", image: "assets/trust/returns.webp", match: /return|استرجاع|استبدال/i },
  { key: "support", titleKey: "trustSupport", image: "assets/trust/support.webp", match: /support|دعم|خدمة/i },
] as const;

export function TrustTabs({ items }: { items: TrustItem[] }) {
  const { L, t } = useStore();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [cycle, setCycle] = useState(0);
  const touchX = useRef<number | null>(null);
  const panels = TRUST_PANELS.map((panel) => ({
    ...panel,
    benefits: items.filter((item) => panel.match.test(`${item.titleEn} ${item.titleAr}`)),
  })).filter((panel) => panel.benefits.length);
  const current = panels[Math.min(active, Math.max(0, panels.length - 1))];

  useEffect(() => {
    if (paused || panels.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      setActive((value) => (value + 1) % panels.length);
      setCycle((value) => value + 1);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [active, cycle, paused, panels.length]);

  if (!current) return null;
  const select = (index: number) => {
    setActive((index + panels.length) % panels.length);
    setCycle((value) => value + 1);
  };
  return (
    <div
      className="trust-tabs"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setPaused(false);
      }}
      onTouchStart={(event) => {
        setPaused(true);
        touchX.current = event.touches[0].clientX;
      }}
      onTouchEnd={(event) => {
        const start = touchX.current;
        touchX.current = null;
        window.setTimeout(() => setPaused(false), 2500);
        if (start === null) return;
        const delta = event.changedTouches[0].clientX - start;
        if (Math.abs(delta) > 48) select(active + (delta < 0 ? 1 : -1));
      }}
    >
      <div className="trust-tablist" role="tablist" aria-label={t("whyAutoZone")}>
        {panels.map((panel, index) => (
          <button
            key={panel.key}
            type="button"
            role="tab"
            aria-selected={index === active}
            className={`trust-tab ${index === active ? "on" : ""}`}
            onClick={() => select(index)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); select(active + 1); }
              if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); select(active - 1); }
            }}
          >
            <span className="trust-num">{String(index + 1).padStart(2, "0")}</span>
            <span>{noWidow(t(panel.titleKey))}</span>
            {index === active && !paused ? <span key={cycle} className="trust-progress" /> : null}
          </button>
        ))}
      </div>
      <div className="trust-panel" role="tabpanel" key={current.key}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetPath(current.image)} alt="" loading="lazy" />
        <div className="trust-panel-copy">
          <span className="trust-panel-num">{String(active + 1).padStart(2, "0")}</span>
          <h3>{noWidow(t(current.titleKey))}</h3>
          {current.benefits.map((item) => (
            <p key={`${item.titleEn}-${item.descEn}`}>
              <strong>{L(asRecord(item), "title")}:</strong> {noWidow(L(asRecord(item), "desc"))}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FaqItem({ faq }: { faq: Faq }) {
  const { L } = useStore();
  return (
    <details className="faq-item">
      <summary>{L(asRecord(faq), "q")}</summary>
      <p>{L(asRecord(faq), "a")}</p>
    </details>
  );
}

export function FitmentNote({ product }: { product: Product }) {
  const { brandName, fitment, t } = useStore();
  if (!fitment.brand) return null;
  const car = [brandName(fitment.brand), fitment.model, fitment.year].filter(Boolean).join(" ");
  const ok = productFitsCar(product, fitment);
  return <p className={`fit-note ${ok ? "ok" : "warn"}`}>{ok ? t("fitOk", { car }) : t("fitNo", { car })}</p>;
}
