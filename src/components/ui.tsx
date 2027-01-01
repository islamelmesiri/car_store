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
  optionalReviewCaption,
  productFitsCar,
  productMatchesQuery,
  routePath,
} from "@/lib/store-data";
import { brandLogo } from "@/lib/brand-logos";
import type { Banner, Brand, Faq, Fitment, Product, Review, TrustItem } from "@/types/store";
import { useStore } from "./store-provider";

const asRecord = (value: unknown) => value as Record<string, unknown>;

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
  const [option, setOption] = useState("");
  const [optionError, setOptionError] = useState(false);
  useEffect(() => {
    setOption(quickView && (quickView.options?.length || 0) === 1 ? quickView.options[0] : "");
    setOptionError(false);
  }, [quickView]);
  if (!quickView) return null;
  const product = quickView;
  const name = L(asRecord(product), "name");
  const needsOption = (product.options?.length || 0) > 1 && !option;
  return (
    <div className="qv-overlay" onClick={() => setQuickView(null)}>
      <div className="qv" role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn qv-close" onClick={() => setQuickView(null)} aria-label={t("close")}>✕</button>
        <div className="qv-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetPath(product.images[0])} alt={name} />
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
  const { L, addToCart, money, setQuickView, t } = useStore();
  const [failedSrc, setFailedSrc] = useState("");
  const originalSrc = assetPath(product.images[0]);
  const imageSrc = failedSrc === originalSrc ? "/assets/logo/logo-transparent-256.webp" : originalSrc;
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
        {/* Plain img preserves admin-uploaded data URLs and the original crop exactly. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc || "/assets/logo/logo-transparent-256.webp"}
          alt={name}
          loading="lazy"
          onError={() => setFailedSrc(originalSrc)}
        />
        </Link>
      </div>
      <div className="body">
        <ProductDisplayHeading product={product} href={`/products/${product.slug}`} reserveCarLine />
        <div className="price">
          <span className="price-current">{money(product.price)}</span>
          {product.compareAt > product.price ? <s className="price-old">{money(product.compareAt)}</s> : null}
        </div>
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
        return normalized !== normalizedQuery && normalized.includes(normalizedQuery);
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
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetPath(suggestion.product.images[0])} alt="" loading="lazy" />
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

export function ReviewCard({
  review,
  featured = false,
  onRatio,
}: {
  review: Review;
  featured?: boolean;
  onRatio?: (id: string, ratio: number) => void;
}) {
  const { L, isAr, setLightbox } = useStore();
  const [failed, setFailed] = useState(false);
  // Captions are optional in every language. Clean each localized value
  // before the language fallback so old dot filler can never reappear.
  const cleanLocalized = (field: "name" | "product") => {
    const localizedValue = optionalReviewCaption(L(asRecord(review), field));
    if (localizedValue) return localizedValue;
    return optionalReviewCaption(review[field]) || optionalReviewCaption(review[`${field}Ar`]);
  };
  const name = cleanLocalized("name");
  const product = cleanLocalized("product");
  const image = assetPath(review.image);
  const label = name || product || (isAr ? "رأي عميل" : "Customer review");
  return (
    <article className={`review-card${featured ? " review-card-featured" : ""}`}>
      <button
        type="button"
        className="review-img"
        onClick={() => image && setLightbox({ src: image, alt: label })}
        aria-label={label}
      >
        {image && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={`${isAr ? "سكرين شوت رأي" : "Review screenshot"}${name ? ` ${name}` : ""}`}
            loading="lazy"
            onLoad={(event) => {
              const img = event.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                onRatio?.(review.id, img.naturalWidth / img.naturalHeight);
              }
            }}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="review-fallback">
            💬
            {name ? (
              <>
                <br />
                {name}
              </>
            ) : null}
          </span>
        )}
      </button>
      {name || product ? (
        <div className="review-meta">
          {name ? <b>{name}</b> : null}
          {product ? <span className="muted">{product}</span> : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Adaptive review masonry. The most vertical screenshot becomes the featured
 * first column (right in Arabic, left in English); shorter screenshots stack
 * in the neighbouring columns. Distribution is recalculated from each
 * image's real aspect ratio, while admin order remains the tie-breaker.
 */
export function ReviewsMasonry({ reviews }: { reviews: Review[] }) {
  const { isAr } = useStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const update = () => setContainerWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Measure screenshots even before their lazy <img> enters the viewport, so
  // the featured/column choice is based on real dimensions, not upload order.
  useEffect(() => {
    let cancelled = false;
    for (const review of reviews) {
      const src = assetPath(review.image);
      if (!src || ratios[review.id]) continue;
      const probe = new window.Image();
      probe.onload = () => {
        if (!cancelled && probe.naturalWidth && probe.naturalHeight) {
          const ratio = probe.naturalWidth / probe.naturalHeight;
          setRatios((current) =>
            current[review.id] === ratio ? current : { ...current, [review.id]: ratio },
          );
        }
      };
      probe.src = src;
    }
    return () => {
      cancelled = true;
    };
    // ratios is intentionally read as a cache; new reviews retrigger via reviews.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviews]);

  const viewportColumns = containerWidth >= 980 ? 4 : containerWidth >= 680 ? 3 : 2;
  const columnsCount = Math.max(1, Math.min(viewportColumns, reviews.length || 1));
  const initialCount = viewportColumns === 4 ? 6 : 5;
  const ratioOf = (review: Review) => ratios[review.id] || 0.8;
  const sortedByTallness = [...reviews].sort(
    (a, b) => ratioOf(a) - ratioOf(b) || (a.order || 0) - (b.order || 0),
  );
  const tallest = sortedByTallness[0];
  const medianRatio = sortedByTallness.length
    ? ratioOf(sortedByTallness[Math.floor(sortedByTallness.length / 2)])
    : 0.8;
  const hasFeatured =
    reviews.length >= 3 && tallest && ratioOf(tallest) < Math.min(0.78, medianRatio * 0.86);

  const visibleReviews = useMemo(() => {
    if (expanded || reviews.length <= initialCount) return reviews;
    if (!hasFeatured || !tallest) return reviews.slice(0, initialCount);
    return [tallest, ...reviews.filter((review) => review.id !== tallest.id)].slice(
      0,
      initialCount,
    );
  }, [expanded, hasFeatured, initialCount, reviews, tallest]);

  const columns = useMemo(() => {
    const result: Review[][] = Array.from({ length: columnsCount }, () => []);
    const heights = Array.from({ length: columnsCount }, () => 0);
    const columnWidth = Math.max(150, (containerWidth || 960) / columnsCount);
    const maxImageHeight = columnsCount === 4 ? 400 : columnsCount === 3 ? 360 : 300;
    const featuredMaxImageHeight = columnsCount === 4 ? 540 : columnsCount === 3 ? 470 : 380;
    const estimate = (review: Review, featured = false) => {
      const imageHeight = Math.min(
        columnWidth / Math.max(0.25, ratioOf(review)),
        featured ? featuredMaxImageHeight : maxImageHeight,
      );
      const hasCaption = Boolean(
        optionalReviewCaption(review.name) ||
          optionalReviewCaption(review.nameAr) ||
          optionalReviewCaption(review.product) ||
          optionalReviewCaption(review.productAr),
      );
      return imageHeight + (hasCaption ? 52 : 0) + 16;
    };

    const rest = [...visibleReviews];
    if (hasFeatured && tallest && rest.some((review) => review.id === tallest.id)) {
      result[0].push(tallest);
      heights[0] += estimate(tallest, true);
      rest.splice(rest.findIndex((review) => review.id === tallest.id), 1);
    }
    // Pack taller screenshots first (admin order breaks ties), then restore
    // admin order inside each column. This avoids one column growing far
    // beyond the featured column when a tall image arrives late in the list.
    rest.sort(
      (a, b) => estimate(b) - estimate(a) || (a.order || 0) - (b.order || 0),
    );
    for (const review of rest) {
      let target = 0;
      for (let index = 1; index < heights.length; index += 1) {
        if (heights[index] < heights[target]) target = index;
      }
      result[target].push(review);
      heights[target] += estimate(review);
    }
    for (const column of result) {
      column.sort((a, b) => {
        if (hasFeatured && tallest && a.id === tallest.id) return -1;
        if (hasFeatured && tallest && b.id === tallest.id) return 1;
        return (a.order || 0) - (b.order || 0);
      });
    }
    return result;
    // ratioOf reads the ratios state captured by this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnsCount, containerWidth, hasFeatured, ratios, tallest, visibleReviews]);

  const recordRatio = (id: string, ratio: number) => {
    setRatios((current) => (current[id] === ratio ? current : { ...current, [id]: ratio }));
  };

  return (
    <div className="reviews-masonry-wrap">
      <div
        ref={containerRef}
        className="reviews-masonry"
        data-columns={columnsCount}
        data-featured={hasFeatured ? "true" : "false"}
      >
        {columns.map((column, columnIndex) => (
          <div className="reviews-column" key={columnIndex}>
            {column.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                featured={Boolean(hasFeatured && tallest && review.id === tallest.id)}
                onRatio={recordRatio}
              />
            ))}
          </div>
        ))}
      </div>
      {reviews.length > initialCount ? (
        <div className="reviews-more">
          <button type="button" className="btn ghost" onClick={() => setExpanded((value) => !value)}>
            {expanded
              ? isAr
                ? "عرض آراء أقل"
                : "Show fewer reviews"
              : isAr
                ? `عرض كل الآراء (${reviews.length})`
                : `Show all reviews (${reviews.length})`}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function BannerSection({ banner }: { banner: Banner }) {
  const { L, isAr, waLink } = useStore();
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
          {isWhatsApp || /^https?:/.test(href) ? (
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
            <span>{t(panel.titleKey)}</span>
            {index === active && !paused ? <span key={cycle} className="trust-progress" /> : null}
          </button>
        ))}
      </div>
      <div className="trust-panel" role="tabpanel" key={current.key}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetPath(current.image)} alt="" loading="lazy" />
        <div className="trust-panel-copy">
          <span className="trust-panel-num">{String(active + 1).padStart(2, "0")}</span>
          <h3>{t(current.titleKey)}</h3>
          {current.benefits.map((item) => (
            <p key={`${item.titleEn}-${item.descEn}`}>
              <strong>{L(asRecord(item), "title")}:</strong> {L(asRecord(item), "desc")}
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
