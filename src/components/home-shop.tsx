"use client";


import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { assetPath, discount, isUniversal, productFitsCar, productMatchesQuery, visible } from "@/lib/store-data";
import { createNewsletterLead } from "@/lib/supabase";
import { brandLogo } from "@/lib/brand-logos";
import { SITE_URL } from "@/lib/site-url";
import { useLocalStorageJSON } from "@/lib/use-local-storage";
import { useDocumentTitle, useStore } from "./store-provider";
import type { Category, Product } from "@/types/store";
import type { TranslationKey } from "@/lib/i18n";
import {
  BannerSection,
  BrandCard,
  EmptyState,
  FaqItem,
  FitmentBar,
  ProductGrid,
  ProductSearch,
  ReviewCard,
  Slider,
  TrustTabs,
} from "./ui";

const asRecord = (value: unknown) => value as Record<string, unknown>;

function cardCount(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isInteger(num) && num >= 1 && num <= 24 ? num : fallback;
}

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 640px)");
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return isMobile;
}

const COLLECTION_ART: Record<string, string> = {
  "floor-mats": "/assets/collections/floor-mats.webp",
  "trunk-mats": "/assets/collections/trunk-mats.webp",
  "car-covers": "/assets/collections/car-covers.webp",
  "key-covers": "/assets/collections/key-covers.webp",
};

function CollectionCard({ category, count }: { category: Category; count: number }) {
  const { L, isAr, t } = useStore();
  const name = L(asRecord(category), "name");
  return (
    <Link className="cat-card collection-entry" href={`/collections/${category.slug}`} aria-label={`${name} — ${count} ${t("products")}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={COLLECTION_ART[category.slug] || assetPath(category.image)} alt="" loading="lazy" />
      <span className="collection-entry-shade" aria-hidden="true" />
      <span className="label collection-entry-label">
        <span className="collection-entry-name">{name}</span>
        <small>{count} {t("products")}</small>
      </span>
      <span className="collection-entry-arrow" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {isAr ? <path d="M19 12H5m6-6-6 6 6 6" /> : <path d="M5 12h14m-6-6 6 6-6 6" />}
        </svg>
      </span>
    </Link>
  );
}

function HeroMedia() {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Only an explicit data-saving preference keeps the poster. Windows
  // "Animation effects off" exposes prefers-reduced-motion; using that to
  // remove the hero made the video silently disappear on desktop while it
  // played on mobile, so it no longer gates this muted background loop.
  const saveData = useSyncExternalStore(
    () => () => {},
    () =>
      Boolean(
        (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
          ?.saveData,
      ),
    () => false,
  );
  const isNarrow = useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia("(max-width: 900px)");
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(max-width: 900px)").matches,
    () => false,
  );
  const src = isNarrow
    ? "/assets/hero/auto-zone-hero-mobile.mp4"
    : "/assets/hero/auto-zone-hero-desktop.mp4";

  useEffect(() => {
    const video = videoRef.current;
    if (!video || saveData) return;
    // React can lose the muted property during hydration in some browsers;
    // set it on the element and ask explicitly so autoplay is not blocked.
    video.muted = true;
    video.defaultMuted = true;
    const play = () => {
      video.muted = true;
      void video.play().catch(() => {
        // The poster remains visible if a browser still refuses autoplay.
      });
    };
    play();
    video.addEventListener("canplay", play);
    document.addEventListener("visibilitychange", play);
    return () => {
      video.removeEventListener("canplay", play);
      document.removeEventListener("visibilitychange", play);
    };
  }, [saveData, src]);

  if (saveData) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="bg hero-poster" id="hero-bg" src="/assets/hero/auto-zone-hero-poster.webp" alt="" fetchPriority="high" />
    );
  }
  return (
    <video
      ref={videoRef}
      key={src}
      className="bg hero-video"
      id="hero-bg"
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      poster="/assets/hero/auto-zone-hero-poster.webp"
      aria-hidden="true"
      tabIndex={-1}
    />
  );
}

/**
 * Sticky search toolbar: it stays visible in its natural place while the
 * customer is passing it. Only after it has actually stuck to the top does
 * scrolling down hide it and scrolling up reveal it (mobile and desktop).
 */
function useSmartToolbar() {
  const [hidden, setHidden] = useState(false);
  const [focused, setFocused] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const naturalTop = useRef<number | null>(null);
  const lastY = useRef(0);

  useEffect(() => {
    lastY.current = window.scrollY;
    let ticking = false;

    const measureNaturalTop = () => {
      const toolbar = toolbarRef.current;
      if (!toolbar) return;
      const stickyTop = Number.parseFloat(window.getComputedStyle(toolbar).top) || 0;
      const rect = toolbar.getBoundingClientRect();
      // While unstuck, rect.top + scrollY is the natural document position.
      // Once stuck, rect.top is pinned at stickyTop and that sum keeps
      // growing, so only refresh the measurement before the sticking point.
      if (naturalTop.current === null || window.scrollY + stickyTop < naturalTop.current) {
        naturalTop.current = rect.top + window.scrollY;
      }
    };

    const update = () => {
      const toolbar = toolbarRef.current;
      if (!toolbar) return;
      measureNaturalTop();
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY.current;
      const stickyTop = Number.parseFloat(window.getComputedStyle(toolbar).top) || 0;
      const natural = naturalTop.current ?? Number.POSITIVE_INFINITY;
      const hasStuck = y + stickyTop > natural + 2;

      if (!hasStuck || focused) {
        setHidden(false);
      } else if (delta > 8) {
        setHidden(true);
      } else if (delta < -8) {
        setHidden(false);
      }
      if (Math.abs(delta) > 4) lastY.current = y;
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        update();
        ticking = false;
      });
    };
    const onResize = () => {
      naturalTop.current = null;
      update();
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [focused]);

  return {
    hidden: hidden && !focused,
    toolbarProps: {
      ref: toolbarRef,
      onFocus: () => { setFocused(true); setHidden(false); },
      onBlur: () => setFocused(false),
    },
  };
}

export function HomePage() {
  const { L, brands, categories, isAr, products, store, t, toast } = useStore();
  const [email, setEmail] = useState("");
  const recentIds = useLocalStorageJSON<string[]>("za_recent", []);
  const hero = store.hero;
  const homeTexts = store.homeTexts;
  const isMobile = useIsMobile();
  const collectionsCount = cardCount(
    isMobile ? store.settings.homeCollectionsMobile : store.settings.homeCollectionsDesktop, 6);
  const favoritesCount = cardCount(
    isMobile ? store.settings.homeFavoritesMobile : store.settings.homeFavoritesDesktop, 8);
  const best = products.filter((product) => product.bestSeller).slice(0, favoritesCount);
  const reviews = visible(store.reviews);
  const banners = visible(store.banners);
  const recentProducts = recentIds
    .map((id) => products.find((product) => product.id === id))
    .filter(Boolean)
    .slice(0, 4);

  useDocumentTitle(L(asRecord(store.settings), "seoTitle"));

  const subscribe = async (event: FormEvent) => {
    event.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast(t("badEmail"));
      return;
    }
    try {
      const list = JSON.parse(window.localStorage.getItem("za_newsletter") || "[]") as unknown[];
      list.push({ email: value, at: new Date().toISOString() });
      window.localStorage.setItem("za_newsletter", JSON.stringify(list));
    } catch {
      // Newsletter storage is local-only, as in the original.
    }
    try {
      await createNewsletterLead(value);
    } catch (error) {
      console.error("Supabase newsletter insert failed", error);
    }
    toast(t("subscribed"));
    setEmail("");
  };

  const phoneDigits = store.settings.phone.replace(/\D/g, "");
  const hasRealPhone = phoneDigits.length >= 10 && phoneDigits !== "201000000000";
  const hasRealEmail = Boolean(store.settings.email) && !store.settings.email.endsWith(".example");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: store.settings.storeName,
    url: SITE_URL,
    description: L(asRecord(store.settings), "seoDesc"),
    ...(hasRealPhone ? { telephone: store.settings.phone } : {}),
    ...(hasRealEmail ? { email: store.settings.email } : {}),
    address: {
      "@type": "PostalAddress",
      addressLocality: L(asRecord(store.settings), "address"),
      addressCountry: "EG",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <section className="hero">
        <HeroMedia />
        <div className="wrap hero-in">
          <span className="eyebrow hero-anim">{L(asRecord(hero), "eyebrow")}</span>
          <h1 className="hero-anim">{L(asRecord(hero), "title")}</h1>
          <p className="hero-anim">{L(asRecord(hero), "subtitle")}</p>
          <div className="hero-cta hero-anim">
            <Link className="btn" href="/shop">
              {L(asRecord(hero), "cta")}
            </Link>
            <Link className="btn ghost" href="/offers">
              {L(asRecord(hero), "cta2")}
            </Link>
          </div>
        </div>
      </section>

      <section className="section brands-section">
        <div className="wrap">
          <div className="section-head">
            <div>
              <span className="eyebrow">{L(homeTexts, "brandsEyebrow")}</span>
              <h2>{L(homeTexts, "brandsTitle")}</h2>
            </div>
            <Link className="btn ghost" href="/shop">
              {t("viewAll")}
            </Link>
          </div>
          <Slider id="brands" className="brands-slider">
            {brands.map((brand) => (
              <BrandCard key={brand.id} brand={brand} />
            ))}
          </Slider>
        </div>
      </section>


      <section className="section reveal">
        <div className="wrap">
          <div className="section-head">
            <div>
              <span className="eyebrow">{L(homeTexts, "catsEyebrow")}</span>
              <h2>{L(homeTexts, "catsTitle")}</h2>
            </div>
            <Link className="btn ghost" href="/collections">
              {t("viewAll")}
            </Link>
          </div>
          <div className="grid g-cats">
            {categories.slice(0, collectionsCount).map((category) => (
              <CollectionCard
                key={category.id}
                category={category}
                count={products.filter((product) => product.category === category.slug).length}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="section reveal">
        <div className="wrap">
          <div className="section-head">
            <div>
              <span className="eyebrow">{L(homeTexts, "bestEyebrow")}</span>
              <h2>{L(homeTexts, "bestTitle")}</h2>
            </div>
            <Link className="btn ghost" href="/shop">
              {t("viewAll")}
            </Link>
          </div>
          {best.length ? (
            <ProductGrid products={best} />
          ) : (
            <EmptyState title={t("noResults")} hint={t("noResultsHint")} ctaHref="/shop" ctaText={t("shopAll")} />
          )}
        </div>
      </section>

      {banners[0] ? <BannerSection banner={banners[0]} /> : null}

      <section className="section reveal">
        <div className="wrap">
          <div className="section-head">
            <div>
              <span className="eyebrow">{L(homeTexts, "reviewsEyebrow")}</span>
              <h2>{L(homeTexts, "reviewsTitle")}</h2>
            </div>
          </div>
          {reviews.length ? (
            <Slider id="reviews" className="reviews-slider">
              {reviews.map((review) => (
                <ReviewCard key={review.id} review={review} />
              ))}
            </Slider>
          ) : (
            <EmptyState title={t("noResults")} ctaHref="/shop" ctaText={t("shopAll")} />
          )}
        </div>
      </section>

      <section className="section reveal">
        <div className="wrap">
          <div className="section-head">
            <div>
              <span className="eyebrow">{L(homeTexts, "trustEyebrow")}</span>
              <h2>{L(homeTexts, "trustTitle")}</h2>
            </div>
          </div>
          <TrustTabs items={store.trust} />
        </div>
      </section>

      {recentProducts.length ? (
        <section className="section reveal">
          <div className="wrap">
            <div className="section-head">
              <h2>{t("recently")}</h2>
            </div>
            <ProductGrid products={recentProducts as typeof products} />
          </div>
        </section>
      ) : null}

      <section className="section reveal">
        <div className="wrap">
          <div className="section-head">
            <div>
              <span className="eyebrow">{L(homeTexts, "faqEyebrow")}</span>
              <h2>{L(homeTexts, "faqTitle")}</h2>
            </div>
            <Link className="btn ghost" href="/faq">
              {t("viewAll")}
            </Link>
          </div>
          {visible(store.faqs).slice(0, 3).map((faq) => (
            <FaqItem key={faq.id} faq={faq} />
          ))}
        </div>
      </section>

      {banners[1] ? <BannerSection banner={banners[1]} /> : null}

      <section className="newsletter">
        <div className="wrap section news-in">
          <div>
            <h2 className="display news-title">{t("stayZone")}</h2>
            <p className="muted">{t("newsHint")}</p>
          </div>
          <form className="news-form" onSubmit={subscribe}>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t("emailPh")}
              aria-label="Email"
            />
            <button className="btn" type="submit">
              {t("subscribe")}
            </button>
          </form>
        </div>
      </section>
      <span className="hidden" aria-hidden="true">
        {isAr ? "" : ""}
      </span>
    </>
  );
}


export function CollectionsIndexPage() {
  const { categories, products, t } = useStore();
  useDocumentTitle(t("collections"));
  return (
    <section className="section">
      <div className="wrap">
        <nav className="crumbs">
          <Link href="/">{t("home")}</Link> / {t("collections")}
        </nav>
        <div className="section-head">
          <div>
            <span className="eyebrow">{t("collections")}</span>
            <h1>{t("collections")}</h1>
            <p className="muted page-desc">{t("collectionsDesc")}</p>
          </div>
        </div>
        <div className="grid g-cats">
          {categories.map((category) => (
            <CollectionCard
              key={category.id}
              category={category}
              count={products.filter((product) => product.category === category.slug).length}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

type SortValue = "featured" | "price-asc" | "price-desc" | "name" | "discount";

function sortProducts(list: Product[], sort: SortValue, nameOf: (p: Product) => string): Product[] {
  const sorted = [...list];
  if (sort === "price-asc") sorted.sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") sorted.sort((a, b) => b.price - a.price);
  else if (sort === "name") sorted.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  else if (sort === "discount") sorted.sort((a, b) => discount(b) - discount(a) || (a.order || 0) - (b.order || 0));
  else sorted.sort((a, b) => Number(b.bestSeller) - Number(a.bestSeller) || (a.order || 0) - (b.order || 0));
  return sorted;
}

function SortSelect({ value, onChange }: { value: SortValue; onChange: (v: SortValue) => void }) {
  const { t } = useStore();
  return (
    <select className="listing-sort" value={value} onChange={(e) => onChange(e.target.value as SortValue)} aria-label={t("sortBy")}>
      <option value="featured">{t("sortFeatured")}</option>
      <option value="price-asc">{t("sortLow")}</option>
      <option value="price-desc">{t("sortHigh")}</option>
      <option value="name">{t("sortName")}</option>
      <option value="discount">{t("sortDiscount")}</option>
    </select>
  );
}

/**
 * Shared discovery block for Collection + Offers pages: prominent car
 * filter, subcategory segmented tabs, in-collection search, sort, active
 * filter chips, real result count, load-more and a useful empty state.
 * In link mode (a subcategory page) tabs are links to sibling collections;
 * in filter mode (the parent collection) tabs filter in place.
 */
function ListingDiscovery({
  baseList,
  childCategories = [],
  parentSlug = "",
  activeSubcategorySlug = "",
  searchPlaceholderKey = "searchInCollection",
  searchScopeLabel,
  defaultSort = "featured",
}: {
  baseList: Product[];
  childCategories?: Category[];
  parentSlug?: string;
  activeSubcategorySlug?: string;
  searchPlaceholderKey?: TranslationKey;
  searchScopeLabel?: string;
  defaultSort?: SortValue;
}) {
  const { L, brandName, categoryName, fitment, isAr, setFitment, t, waLink } = useStore();
  const router = useRouter();
  const linkMode = Boolean(activeSubcategorySlug);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortValue>(defaultSort);
  const [selectedSubcategory, setSelectedSubcategory] = useState("");
  const [typesOpen, setTypesOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const smartToolbar = useSmartToolbar();
  const resetPage = () => setVisibleCount(24);

  const carAndSearch = useMemo(
    () =>
      baseList.filter(
        (product) =>
          productFitsCar(product, fitment) &&
          productMatchesQuery(
            product,
            query,
            `${categoryName(product.category)} ${categoryName(product.subcategory || product.category)}`,
          ),
      ),
    [baseList, categoryName, fitment, query],
  );
  const activeSub = linkMode ? activeSubcategorySlug : selectedSubcategory;
  const list = useMemo(() => {
    const filtered = activeSub
      ? carAndSearch.filter((product) => product.subcategory === activeSub)
      : carAndSearch;
    return sortProducts(filtered, sort, (p) => L(asRecord(p), "name"));
  }, [L, activeSub, carAndSearch, sort]);

  const carLabel = fitment.brand
    ? [brandName(fitment.brand), fitment.model, fitment.year].filter(Boolean).join(" ")
    : "";
  const hasActiveFilters = Boolean(
    fitment.brand || query.trim() || (!linkMode && selectedSubcategory) || sort !== defaultSort,
  );
  const clearAll = () => {
    setQuery("");
    setSort(defaultSort);
    setSelectedSubcategory("");
    setFitment({});
    resetPage();
  };
  const goShopAll = () => {
    setFitment({});
    router.push("/shop");
  };
  const goShopOffers = () => {
    setFitment({});
    router.push("/offers");
  };
  const waHref = waLink(
    isAr
      ? `أهلًا AUTO ZONE، عايز أكد توافق منتج مع عربيتي${carLabel ? ` ${carLabel}` : ""}.`
      : `Hi AUTO ZONE, I want to confirm fitment for my car${carLabel ? ` ${carLabel}` : ""}.`,
  );
  const tabCount = (slug: string) =>
    slug ? carAndSearch.filter((p) => p.subcategory === slug).length : carAndSearch.length;
  const typeOptions = [
    {
      slug: "",
      label: t("allFloorMats"),
      count: tabCount(""),
      href: parentSlug ? `/collections/${parentSlug}` : "",
    },
    ...childCategories.map((child) => ({
      slug: child.slug,
      label: L(asRecord(child), "name"),
      count: tabCount(child.slug),
      href: `/collections/${child.slug}`,
    })),
  ];
  const activeTypeSlug = linkMode ? activeSubcategorySlug : selectedSubcategory;
  const hasMoreTypes = typeOptions.length > 4;
  const visibleTypeOptions = hasMoreTypes
    ? typeOptions.slice(0, 3).some((option) => option.slug === activeTypeSlug)
      ? typeOptions.slice(0, 3)
      : [
          ...typeOptions.slice(0, 2),
          ...typeOptions.filter((option) => option.slug === activeTypeSlug),
        ]
    : typeOptions;
  const renderTypeOption = (
    option: (typeof typeOptions)[number],
    className = "subcategory-tab",
  ) => {
    const active = activeTypeSlug === option.slug;
    const content = (
      <>
        <span>{option.label}</span>
        <small>{option.count}</small>
      </>
    );
    return linkMode ? (
      <Link
        key={option.slug || "all"}
        role="tab"
        aria-selected={active}
        className={`${className} ${active ? "on" : ""}`}
        href={option.href}
        onClick={() => setTypesOpen(false)}
      >
        {content}
      </Link>
    ) : (
      <button
        key={option.slug || "all"}
        type="button"
        role="tab"
        aria-selected={active}
        className={`${className} ${active ? "on" : ""}`}
        onClick={() => {
          setSelectedSubcategory(option.slug);
          setTypesOpen(false);
          resetPage();
        }}
      >
        {content}
      </button>
    );
  };

  return (
    <div className="listing-discovery">
      {childCategories.length ? (
        <>
          <div className="subcategory-tabs" role="tablist" aria-label={t("subcategory")}>
            {visibleTypeOptions.map((option) => renderTypeOption(option))}
            {hasMoreTypes ? (
              <button
                type="button"
                className="subcategory-tab subcategory-more"
                onClick={() => setTypesOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={typesOpen}
              >
                <span>{t("moreTypes")}</span>
                <small>+{typeOptions.length - visibleTypeOptions.length}</small>
              </button>
            ) : null}
          </div>
          <div
            className={`sheet-overlay ${typesOpen ? "open" : ""}`}
            onClick={() => setTypesOpen(false)}
          />
          <div
            className={`bottom-sheet types-sheet ${typesOpen ? "open" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={t("chooseType")}
          >
            <div className="sheet-head">
              <h3 className="display">{t("chooseType")}</h3>
              <button className="icon-btn" onClick={() => setTypesOpen(false)} aria-label={t("close")}>
                ✕
              </button>
            </div>
            <div className="sheet-body types-sheet-body">
              {typeOptions.map((option) => renderTypeOption(option, "subcategory-sheet-option"))}
            </div>
          </div>
        </>
      ) : null}
      <FitmentBar mode="filter" compact onApply={resetPage} />
      <div className={`listing-toolbar smart-toolbar ${smartToolbar.hidden ? "toolbar-hidden" : ""}`} {...smartToolbar.toolbarProps}>
        <ProductSearch
          className="search listing-search"
          placeholder={t(searchPlaceholderKey)}
          value={query}
          onChange={(next) => { setQuery(next); resetPage(); }}
          scopeProducts={baseList.filter(
            (product) =>
              productFitsCar(product, fitment) &&
              (!activeSub || product.subcategory === activeSub),
          )}
          scopeLabel={searchScopeLabel}
        />
        <SortSelect value={sort} onChange={(v) => { setSort(v); resetPage(); }} />
        <p className="listing-count" aria-live="polite">
          {t("resultsCount", { n: list.length })}
        </p>
      </div>
      {hasActiveFilters ? (
        <div className="active-filters" aria-label={t("activeFilters")}>
          {fitment.brand ? (
            <span className="filter-chip">
              {t("yourCar", { car: carLabel })}
              <button type="button" aria-label={`${t("removeFilter")}: ${carLabel}`} onClick={() => { setFitment({}); resetPage(); }}>✕</button>
            </span>
          ) : null}
          {!linkMode && selectedSubcategory ? (
            <span className="filter-chip">
              {categoryName(selectedSubcategory)}
              <button type="button" aria-label={`${t("removeFilter")}: ${categoryName(selectedSubcategory)}`} onClick={() => { setSelectedSubcategory(""); resetPage(); }}>✕</button>
            </span>
          ) : null}
          {query.trim() ? (
            <span className="filter-chip">
              “{query.trim()}”
              <button type="button" aria-label={`${t("removeFilter")}: ${query.trim()}`} onClick={() => { setQuery(""); resetPage(); }}>✕</button>
            </span>
          ) : null}
          <button className="btn ghost small" type="button" onClick={clearAll}>
            {t("clearAllFilters")}
          </button>
        </div>
      ) : null}
      <div className="page-body listing-body">
        {list.length ? (
          <>
            <div
              className="listing-results"
              key={`${activeSub}|${fitment.brand || ""}|${fitment.model || ""}|${fitment.year || ""}|${query}|${sort}`}
            >
              <ProductGrid products={list.slice(0, visibleCount)} />
            </div>
            <p className="muted listing-showing">
              {t("showingCount", { shown: Math.min(visibleCount, list.length), total: list.length })}
            </p>
            {visibleCount < list.length ? (
              <div className="load-more-row">
                <button className="btn ghost" type="button" onClick={() => setVisibleCount((c) => c + 24)}>
                  {t("loadMore")} ({list.length - visibleCount})
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="empty listing-empty">
            <h3>{fitment.brand ? t("noFitCollection") : t("noResults")}</h3>
            <p className="muted">{fitment.brand ? t("noFitCollectionHint") : t("noResultsHint")}</p>
            <div className="empty-actions">
              {fitment.brand ? (
                <>
                  <button className="btn" type="button" onClick={goShopAll}>
                    {t("shopAllProducts")}
                  </button>
                  <button className="btn ghost" type="button" onClick={goShopOffers}>
                    {t("shopOffers")}
                  </button>
                </>
              ) : (
                <>
                  {hasActiveFilters ? (
                    <button className="btn ghost" type="button" onClick={clearAll}>
                      {t("clearAllFilters")}
                    </button>
                  ) : null}
                  <a className="btn ghost" href={waHref} target="_blank" rel="noreferrer">
                    {t("confirmFitWa")}
                  </a>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const COLLECTION_DESC: Record<string, TranslationKey> = {
  "floor-mats": "floorMatsDesc",
  "sahler-turkish-floor-mats": "sahlerDesc",
  "tpe-custom-floor-mats": "tpeDesc",
  "tpe-7-seat-floor-mats": "tpe7Desc",
  "trunk-mats": "trunkMatsDesc",
  "car-covers": "carCoversDesc",
  "key-covers": "keyCoversDesc",
};

export function ShopPage({
  initialQuery = "",
  initialBrand = "",
  initialModel = "",
  initialYear = "",
  initialCategory = "",
}: {
  initialQuery?: string;
  /** Car from a "Shop all for your car" link: brand slug + optional model/year. */
  initialBrand?: string;
  initialModel?: string;
  initialYear?: string;
  initialCategory?: string;
}) {
  const { L, brandName, categories, subcategories, categoryName, fitment, isAr, money, products, setFitment, store, t } = useStore();
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);

  // A car in the URL becomes the selected car, so this page lists every
  // product that fits it (same fitment filter as the bar above).
  useEffect(() => {
    if (initialBrand) {
      setFitment({ brand: initialBrand, model: initialModel || "", year: initialYear || "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBrand, initialModel, initialYear]);
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(() => {
    if (!initialCategory) return new Set();
    if (categories.some((category) => category.slug === initialCategory)) return new Set([initialCategory]);
    const parent = subcategories.find((category) => category.slug === initialCategory)?.parentSlug;
    return new Set(parent ? [parent] : []);
  });
  const [selectedSubcategories, setSelectedSubcategories] = useState<Set<string>>(
    () => new Set(initialCategory && subcategories.some((category) => category.slug === initialCategory) ? [initialCategory] : []),
  );
  const [visibleCount, setVisibleCount] = useState(24);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [maxPriceValue, setMaxPriceValue] = useState(0);
  const [sort, setSort] = useState<SortValue>("featured");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const smartToolbar = useSmartToolbar();
  const visibleSubcategories = subcategories.filter(
    (category) => category.parentSlug && selectedCategories.has(category.parentSlug),
  );
  const maxPrice = Math.max(...products.map((product) => product.price), 1000);

  useDocumentTitle(`${t("shopAll")} — ${store.settings.storeName}`);

  useEffect(() => {
    document.body.classList.toggle("no-scroll", filtersOpen);
    return () => document.body.classList.remove("no-scroll");
  }, [filtersOpen]);

  const suggestionScope = useMemo(
    () =>
      products.filter(
        (product) =>
          productFitsCar(product, fitment) &&
          (selectedCategories.size === 0 || selectedCategories.has(product.category)) &&
          (selectedSubcategories.size === 0 || selectedSubcategories.has(product.subcategory || "")) &&
          (!inStockOnly || product.stock > 0) &&
          (!maxPriceValue || product.price <= maxPriceValue),
      ),
    [fitment, inStockOnly, maxPriceValue, products, selectedCategories, selectedSubcategories],
  );

  const filtered = useMemo(() => {
    const list = products.filter(
      (product) =>
        productMatchesQuery(product, query, `${categoryName(product.category)} ${categoryName(product.subcategory || product.category)}`) &&
        productFitsCar(product, fitment) &&
        (selectedCategories.size === 0 || selectedCategories.has(product.category)) &&
        (selectedSubcategories.size === 0 || selectedSubcategories.has(product.subcategory || "")) &&
        (!inStockOnly || product.stock > 0) &&
        (!maxPriceValue || product.price <= maxPriceValue),
    );
    if (sort === "price-asc") list.sort((a, b) => a.price - b.price);
    else if (sort === "price-desc") list.sort((a, b) => b.price - a.price);
    else if (sort === "name")
      list.sort((a, b) => L(asRecord(a), "name").localeCompare(L(asRecord(b), "name")));
    else if (sort === "discount") list.sort((a, b) => discount(b) - discount(a));
    else
      list.sort(
        (a, b) => Number(b.bestSeller) - Number(a.bestSeller) || (a.order || 0) - (b.order || 0),
      );
    return list;
  }, [
    L,
    categoryName,
    fitment,
    inStockOnly,
    maxPriceValue,
    products,
    query,
    selectedCategories,
    selectedSubcategories,
    sort,
  ]);

  const clearFilters = () => {
    setQuery("");
    setSelectedCategories(new Set());
    setSelectedSubcategories(new Set());
    setInStockOnly(false);
    setMaxPriceValue(0);
    setSort("featured");
    setFitment({});
    setVisibleCount(24);
    router.replace("/shop");
  };

  const goShopAll = () => {
    setQuery("");
    setSelectedCategories(new Set());
    setSelectedSubcategories(new Set());
    setInStockOnly(false);
    setMaxPriceValue(0);
    setSort("featured");
    setFitment({});
    setVisibleCount(24);
    router.push("/shop");
  };
  const goShopOffers = () => {
    setFitment({});
    router.push("/offers");
  };

  const toggleSetValue = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    value: string,
    checked: boolean,
  ) => {
    setVisibleCount(24);
    setter((current) => {
      const next = new Set(current);
      if (checked) next.add(value);
      else next.delete(value);
      return next;
    });
  };

  const categoryCount = (slug: string) =>
    products.filter((product) => product.category === slug && productFitsCar(product, fitment)).length;
  const subcategoryCount = (slug: string) =>
    products.filter((product) => product.subcategory === slug && productFitsCar(product, fitment)).length;

  // Car choice lives in the fitment bar above; the sidebar only narrows by
  // collection, type, availability and price (no duplicated brand list).
  const filters = (
    <>
      <div className="f-group">
        <h4>{t("collection")}</h4>
        {categories.map((category) => (
          <label className="check" key={category.slug}>
            <input
              type="checkbox"
              value={category.slug}
              checked={selectedCategories.has(category.slug)}
              onChange={(event) => {
                toggleSetValue(setSelectedCategories, category.slug, event.target.checked);
                if (!event.target.checked) {
                  setSelectedSubcategories((current) =>
                    new Set(
                      [...current].filter(
                        (slug) =>
                          subcategories.find((item) => item.slug === slug)?.parentSlug !== category.slug,
                      ),
                    ),
                  );
                }
              }}
            />
            <span>{L(asRecord(category), "name")}</span>
            <small className="check-count">{categoryCount(category.slug)}</small>
          </label>
        ))}
      </div>
      {visibleSubcategories.length ? (
      <div className="f-group">
        <h4>{t("subcategory")}</h4>
        {visibleSubcategories.map((category) => (
          <label className="check" key={category.slug}>
            <input
              type="checkbox"
              value={category.slug}
              checked={selectedSubcategories.has(category.slug)}
              onChange={(event) =>
                toggleSetValue(setSelectedSubcategories, category.slug, event.target.checked)
              }
            />
            <span>{L(asRecord(category), "name")}</span>
            <small className="check-count">{subcategoryCount(category.slug)}</small>
          </label>
        ))}
      </div>
      ) : null}
      <div className="f-group">
        <h4>{t("availability")}</h4>
        <label className="check">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(event) => { setInStockOnly(event.target.checked); setVisibleCount(24); }}
          />
          <span>{t("inStockOnly")}</span>
        </label>
        <label className="max-label">
          {t("maxPrice")}: <b>{money(maxPriceValue || maxPrice)}</b>
        </label>
        <input
          type="range"
          min={300}
          max={maxPrice}
          step={50}
          value={maxPriceValue || maxPrice}
          onChange={(event) => { setMaxPriceValue(Number(event.target.value)); setVisibleCount(24); }}
          aria-label={t("maxPrice")}
        />
      </div>
      <button className="btn ghost block" onClick={clearFilters}>
        {t("clearFilters")}
      </button>
    </>
  );

  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("shop")}</span>
        <h1>{t("shopAll")}</h1>
      </div>
      <FitmentBar mode="filter" compact onApply={() => setVisibleCount(24)} />
      {fitment.brand ? (
        <p className="car-chip">
          {t("yourCar", {
            car: [brandName(fitment.brand), fitment.model, fitment.year].filter(Boolean).join(" "),
          })}{" "}
          <button className="btn ghost small" type="button" onClick={() => { setFitment({}); setVisibleCount(24); }}>
            {t("clearCar")}
          </button>
        </p>
      ) : null}
      <div className="shop-layout">
        <aside className="filters">
          <h3 className="display">{t("filters")}</h3>
          {filters}
        </aside>
        <div>
          <div className={`shop-top smart-toolbar ${smartToolbar.hidden ? "toolbar-hidden" : ""}`} {...smartToolbar.toolbarProps}>
            <ProductSearch
              className="search"
              placeholder={t("searchPh")}
              value={query}
              onChange={(next) => { setQuery(next); setVisibleCount(24); }}
              scopeProducts={suggestionScope}
              scopeLabel={isAr ? "الاقتراحات من كل المنتجات المناسبة لفلاترك" : "Suggestions match your current filters"}
            />
            <button className="btn ghost filters-btn" onClick={() => setFiltersOpen(true)}>
              {t("filters")}
              {selectedCategories.size + selectedSubcategories.size + (inStockOnly ? 1 : 0) + (maxPriceValue ? 1 : 0) ? (
                <span className="filters-count">
                  {selectedCategories.size + selectedSubcategories.size + (inStockOnly ? 1 : 0) + (maxPriceValue ? 1 : 0)}
                </span>
              ) : null}
            </button>
            <SortSelect value={sort} onChange={(v) => { setSort(v); setVisibleCount(24); }} />
          </div>
          <p className="muted" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? t("product") : t("products")}
          </p>
          {selectedCategories.size || selectedSubcategories.size || inStockOnly || maxPriceValue ? (
            <div className="active-filters" aria-label={t("activeFilters")}>
              {[...selectedCategories].map((slug) => (
                <span className="filter-chip" key={slug}>
                  {categoryName(slug)}
                  <button type="button" aria-label={`${t("removeFilter")}: ${categoryName(slug)}`} onClick={() => toggleSetValue(setSelectedCategories, slug, false)}>✕</button>
                </span>
              ))}
              {[...selectedSubcategories].map((slug) => (
                <span className="filter-chip" key={slug}>
                  {categoryName(slug)}
                  <button type="button" aria-label={`${t("removeFilter")}: ${categoryName(slug)}`} onClick={() => toggleSetValue(setSelectedSubcategories, slug, false)}>✕</button>
                </span>
              ))}
              {inStockOnly ? (
                <span className="filter-chip">
                  {t("inStockOnly")}
                  <button type="button" aria-label={`${t("removeFilter")}: ${t("inStockOnly")}`} onClick={() => { setInStockOnly(false); setVisibleCount(24); }}>✕</button>
                </span>
              ) : null}
              {maxPriceValue ? (
                <span className="filter-chip">
                  {t("maxPrice")}: {money(maxPriceValue)}
                  <button type="button" aria-label={`${t("removeFilter")}: ${t("maxPrice")}`} onClick={() => { setMaxPriceValue(0); setVisibleCount(24); }}>✕</button>
                </span>
              ) : null}
            </div>
          ) : null}
          {filtered.length ? (
            <>
              <ProductGrid products={filtered.slice(0, visibleCount)} />
              {visibleCount < filtered.length ? (
                <div className="load-more-row">
                  <button className="btn ghost" type="button" onClick={() => setVisibleCount((count) => count + 24)}>
                    {t("loadMore")} ({filtered.length - visibleCount})
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            fitment.brand ? (
              <div className="empty listing-empty">
                <h3>{t("noFitResults")}</h3>
                <p className="muted">{t("noFitHint")}</p>
                <div className="empty-actions">
                  <button className="btn" type="button" onClick={goShopAll}>
                    {t("shopAllProducts")}
                  </button>
                  <button className="btn ghost" type="button" onClick={goShopOffers}>
                    {t("shopOffers")}
                  </button>
                </div>
              </div>
            ) : (
              <EmptyState
                title={t("noResults")}
                hint={t("noResultsHint")}
                ctaText={t("clearFilters")}
                onCta={clearFilters}
              />
            )
          )}
        </div>
      </div>
      <div
        className={`sheet-overlay ${filtersOpen ? "open" : ""}`}
        onClick={() => setFiltersOpen(false)}
      />
      <div
        className={`bottom-sheet ${filtersOpen ? "open" : ""}`}
        role="dialog"
        aria-label={t("filters")}
      >
        <div className="sheet-head">
          <h3 className="display">{t("filters")}</h3>
          <button className="icon-btn" onClick={() => setFiltersOpen(false)} aria-label={t("close")}>
            ✕
          </button>
        </div>
        <div className="sheet-body">{filters}</div>
        <div className="sheet-foot">
          <button className="btn block" onClick={() => setFiltersOpen(false)}>
            {t("applyFilters")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function BrandPage({ slug }: { slug: string }) {
  const { L, brandBySlug, categoryName, fitment, isAr, products, setFitment, store, t } = useStore();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortValue>("featured");
  const router = useRouter();
  const [logoFailed, setLogoFailed] = useState(false);
  const brand = brandBySlug(slug);
  // The page brand is the selection: never show a previously saved other car.
  const [car, setCar] = useState(() => ({
    brand: slug,
    model: fitment.brand === slug ? fitment.model || "" : "",
    year: fitment.brand === slug ? fitment.year || "" : "",
  }));
  const [visibleCount, setVisibleCount] = useState(24);
  const smartToolbar = useSmartToolbar();
  const carList = brand ? products.filter((product) => productFitsCar(product, car)) : [];
  const list = sortProducts(
    carList.filter((product) =>
      productMatchesQuery(product, query, `${categoryName(product.category)} ${categoryName(product.subcategory || product.category)}`),
    ),
    sort,
    (p) => L(asRecord(p), "name"),
  );
  const specific = list.filter((product) => !isUniversal(product));
  const universal = list.filter((product) => isUniversal(product));
  useDocumentTitle(
    brand
      ? `${L(asRecord(brand), "name")} ${isAr ? "إكسسوارات" : "Accessories"} — ${store.settings.storeName}`
      : t("notFound"),
  );
  if (!brand || brand.hidden) return <NotFoundContent />;

  const applyCar = (next: { brand?: string; model?: string; year?: string }) => {
    setVisibleCount(24);
    if (next.brand && next.brand !== slug) {
      router.push(`/cars/${next.brand}`);
      return;
    }
    setCar({ brand: slug, model: next.model || "", year: next.year || "" });
  };

  return (
    <div className="wrap">
      <nav className="crumbs">
        <Link href="/">{t("home")}</Link> / <Link href="/shop">{t("cars")}</Link> /{" "}
        {L(asRecord(brand), "name")}
      </nav>
      <div className="page-head brand-head">
        {brandLogo(brand) && !logoFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="brand-head-logo"
            src={assetPath(brandLogo(brand))}
            alt={`${L(asRecord(brand), "name")} logo`}
            style={brandLogo(brand).includes("jsdelivr") ? { filter: "invert(1)" } : undefined}
            onError={() => setLogoFailed(true)}
          />
        ) : null}
        <div>
          <span className="eyebrow">{isAr ? "إكسسوارات سيارات" : "Car Accessories"}</span>
          <h1>
            {L(asRecord(brand), "name")} {isAr ? "إكسسوارات" : "Accessories"}
          </h1>
          <p className="muted page-desc">
            {L(asRecord(brand), "desc")} {list.length} {t("products")}.
          </p>
        </div>
      </div>
      <FitmentBar initialBrand={slug} mode="filter" compact onApply={applyCar} />
      <div className={`listing-toolbar smart-toolbar ${smartToolbar.hidden ? "toolbar-hidden" : ""}`} {...smartToolbar.toolbarProps}>
        <ProductSearch
          className="search listing-search"
          placeholder={t("searchInCollection")}
          value={query}
          onChange={(next) => { setQuery(next); setVisibleCount(24); }}
          scopeProducts={carList}
          scopeLabel={isAr ? `الاقتراحات من منتجات ${L(asRecord(brand), "name")} المناسبة لاختيارك` : `Suggestions from ${L(asRecord(brand), "name")} products for your selection`}
        />
        <SortSelect value={sort} onChange={(v) => { setSort(v); setVisibleCount(24); }} />
        <p className="listing-count" aria-live="polite">{t("resultsCount", { n: list.length })}</p>
      </div>
      <div className="page-body">
        {list.length ? (
          <>
            {specific.length ? (
              <>
                <h2 className="fit-section-title">
                  {t("fitForBrand", { brand: L(asRecord(brand), "name") })}
                </h2>
                <ProductGrid products={specific.slice(0, visibleCount)} />
              </>
            ) : null}
            {visibleCount < list.length ? (
              <div className="load-more-row">
                <button className="btn ghost" type="button" onClick={() => setVisibleCount((count) => count + 24)}>
                  {t("loadMore")} ({list.length - visibleCount})
                </button>
              </div>
            ) : null}
            {universal.length && visibleCount > specific.length ? (
              <>
                <h2 className="fit-section-title">{t("universalFit")}</h2>
                <ProductGrid products={universal.slice(0, Math.max(0, visibleCount - specific.length))} />
              </>
            ) : null}
          </>
        ) : (
          <div className="empty listing-empty">
            <h3>{t("noFitResults")}</h3>
            <p className="muted">{t("noFitHint")}</p>
            <div className="empty-actions">
              <button className="btn" type="button" onClick={() => { setFitment({}); router.push("/shop"); }}>
                {t("shopAllProducts")}
              </button>
              <button className="btn ghost" type="button" onClick={() => { setFitment({}); router.push("/offers"); }}>
                {t("shopOffers")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function CollectionPage({ slug }: { slug: string }) {
  const { L, categoryBySlug, isAr, subcategories, products, store, t } = useStore();
  const category = categoryBySlug(slug);
  const parentSlug = category?.parentSlug || "";
  const childCategories = parentSlug
    ? subcategories.filter((item) => item.parentSlug === parentSlug)
    : subcategories.filter((item) => item.parentSlug === slug);
  const baseList = category
    ? products.filter((product) => product.category === (parentSlug || slug))
    : [];
  const ownCount = category
    ? parentSlug
      ? baseList.filter((product) => product.subcategory === slug).length
      : baseList.length
    : 0;
  useDocumentTitle(
    category ? `${L(asRecord(category), "name")} — ${store.settings.storeName}` : t("notFound"),
  );
  if (!category || category.hidden) return <NotFoundContent />;
  const descKey = COLLECTION_DESC[slug];

  return (
    <div className="wrap">
      <nav className="crumbs">
        <Link href="/">{t("home")}</Link> / <Link href="/collections">{t("collections")}</Link> /{" "}
        {parentSlug ? (
          <>
            <Link href={`/collections/${parentSlug}`}>
              {L(asRecord(categoryBySlug(parentSlug) || category), "name")}
            </Link>{" "}
            / {L(asRecord(category), "name")}
          </>
        ) : (
          L(asRecord(category), "name")
        )}
      </nav>
      <div className="page-head listing-head">
        <span className="eyebrow">{t("collection")}</span>
        <h1>{L(asRecord(category), "name")}</h1>
        <p className="muted page-desc">
          {descKey ? `${t(descKey)} ` : ""}
          {ownCount} {ownCount === 1 ? t("product") : t("products")}.
        </p>
      </div>
      <ListingDiscovery
        key={slug}
        baseList={baseList}
        childCategories={childCategories}
        parentSlug={parentSlug}
        activeSubcategorySlug={parentSlug ? slug : ""}
        searchScopeLabel={isAr ? `الاقتراحات من ${L(asRecord(category), "name")} بس` : `Suggestions from ${L(asRecord(category), "name")} only`}
      />
    </div>
  );
}

export function OffersPage() {
  const { isAr, products, store, t } = useStore();
  const list = useMemo(
    () => products.filter((product) => discount(product) > 0),
    [products],
  );
  useDocumentTitle(`${t("offers")} — ${store.settings.storeName}`);

  return (
    <div className="wrap">
      <nav className="crumbs">
        <Link href="/">{t("home")}</Link> / {t("offers")}
      </nav>
      <div className="page-head listing-head">
        <span className="eyebrow">{t("offers")}</span>
        <h1>{isAr ? "عروض خاصة" : "Special Offers"}</h1>
        <p className="muted page-desc">
          {t("offersDesc")} {t("offersCount", { n: list.length })}
        </p>
      </div>
      <ListingDiscovery baseList={list} searchPlaceholderKey="searchOffers" searchScopeLabel={isAr ? "الاقتراحات من العروض بس" : "Suggestions from offers only"} defaultSort="discount" />
    </div>
  );
}

export function NotFoundContent() {
  const { L, brands, t } = useStore();
  useDocumentTitle(t("notFound"));
  return (
    <div className="wrap">
      <div className="success">
        <div className="big">🧭</div>
        <h1 className="display success-title">{t("notFound")}</h1>
        <p className="muted success-hint">{t("notFoundHint")}</p>
        <div className="success-actions">
          <Link className="btn" href="/">
            {t("backHome")}
          </Link>
          <Link className="btn ghost" href="/shop">
            {t("shopAll")}
          </Link>
        </div>
        <div className="compat notfound-links">
          {brands
            .filter((brand) => brand.featured)
            .slice(0, 8)
            .map((brand) => (
              <Link key={brand.slug} href={`/cars/${brand.slug}`}>
                {L(asRecord(brand), "name")}
              </Link>
            ))}
        </div>
      </div>
    </div>
  );
}

export function FavoritesPage() {
  const { favorites, products, t } = useStore();
  useDocumentTitle(t("favorites"));
  const list = favorites
    .map((id) => products.find((product) => product.id === id))
    .filter(Boolean) as typeof products;
  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("favorites")}</span>
        <h1>{t("favorites")}</h1>
        <p className="muted page-desc">{list.length} {list.length === 1 ? t("product") : t("products")}.</p>
      </div>
      <div className="page-body">
        {list.length ? (
          <ProductGrid products={list} />
        ) : (
          <EmptyState title={t("emptyFavorites")} hint={t("emptyFavoritesHint")} ctaHref="/shop" ctaText={t("shopAll")} />
        )}
      </div>
    </div>
  );
}
