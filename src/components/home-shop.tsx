"use client";


import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { assetPath, discount, isUniversal, productFitsCar, productMatchesQuery, productNameMatchesQuery, visible } from "@/lib/store-data";
import { createNewsletterLead, isSupabaseConfigured } from "@/lib/supabase";
import { brandLogo } from "@/lib/brand-logos";
import { SITE_URL } from "@/lib/site-url";
import { readLocalJSON, safeSetLocalStorage } from "@/lib/use-local-storage";
import { useDocumentTitle, useStore } from "./store-provider";
import {
  ActiveFilterChips,
  FiltersButton,
  ListingFiltersPanel,
  ListingFiltersSheet,
  useCarUrlSync,
  useDebouncedParam,
  useListingParams,
  type FilterChip,
  type SortValue,
} from "./listing-filters";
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
  ReviewsShowcase,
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
  const [subscribing, setSubscribing] = useState(false);
  const heroCarRef = useRef<HTMLElement | null>(null);

  // Desktop hero car stays below the first screen and reveals calmly
  // when the visitor scrolls to it. Mobile/tablet always show it.
  useEffect(() => {
    const node = heroCarRef.current;
    if (!node) return;
    if (window.matchMedia("(max-width: 1023px)").matches ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.classList.add("is-visible");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          node.classList.add("is-visible");
          observer.disconnect();
        }
      },
      { threshold: 0.22 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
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

  useDocumentTitle(L(asRecord(store.settings), "seoTitle"));

  const subscribe = async (event: FormEvent) => {
    event.preventDefault();
    if (subscribing) return;
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast(t("badEmail"));
      return;
    }
    // Success is shown only after the lead actually lands (م10). With
    // no backend configured there is no real subscription to confirm.
    if (!isSupabaseConfigured) {
      toast(t("newsletterError"));
      return;
    }
    setSubscribing(true);
    try {
      await createNewsletterLead(value);
    } catch {
      setSubscribing(false);
      toast(t("newsletterError"));
      return;
    }
    setSubscribing(false);
    const list = readLocalJSON("za_newsletter", [] as unknown[], (stored) =>
      Array.isArray(stored) ? stored : [],
    );
    list.push({ email: value, at: new Date().toISOString() });
    safeSetLocalStorage("za_newsletter", JSON.stringify(list.slice(-50)));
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
      <section className="hero hero-calm">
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
        <picture className="hero-calm-car" ref={heroCarRef}>
          <source media="(max-width: 640px)" srcSet="/assets/hero/hero-car-premium-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/hero/hero-car-premium.webp" alt="" fetchPriority="high" />
        </picture>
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
          {reviews.length ? (
            <ReviewsShowcase
              reviews={reviews}
              eyebrow={L(homeTexts, "reviewsEyebrow")}
              title={L(homeTexts, "reviewsTitle")}
            />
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
            <button className="btn" type="submit" disabled={subscribing}>
              {subscribing ? t("loading") : t("subscribe")}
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

function sortProducts(list: Product[], sort: SortValue, nameOf: (p: Product) => string): Product[] {
  const sorted = [...list];
  if (sort === "price-asc") sorted.sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") sorted.sort((a, b) => b.price - a.price);
  else if (sort === "name") sorted.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  else if (sort === "discount") sorted.sort((a, b) => discount(b) - discount(a) || (a.order || 0) - (b.order || 0));
  else sorted.sort((a, b) => Number(b.bestSeller) - Number(a.bestSeller) || (a.order || 0) - (b.order || 0));
  return sorted;
}

/**
 * With a search query, products matching in their name/category rank
 * above products that only mention the words in the description;
 * the chosen sort order is preserved inside each group.
 */
function rankByQuery(
  list: Product[],
  query: string,
  categoryName: (slug: string) => string,
): Product[] {
  if (!query.trim()) return list;
  const extra = (p: Product) =>
    `${categoryName(p.category)} ${categoryName(p.subcategory || p.category)}`;
  return [
    ...list.filter((p) => productNameMatchesQuery(p, query, extra(p))),
    ...list.filter((p) => !productNameMatchesQuery(p, query, extra(p))),
  ];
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
 * In link mode (a subcategory page) tabs are links to sibling collections
 * carrying the current query string; in filter mode (the parent
 * collection) tabs filter in place. Car/search/sort/subcategory (and the
 * category param on Offers) are synced with the URL, so refresh, back
 * and shared links restore the same list. The car itself is cleared
 * from the fitment bar only — no duplicate clear control in the chips.
 */
function ListingDiscovery({
  baseList,
  childCategories = [],
  parentSlug = "",
  activeSubcategorySlug = "",
  searchPlaceholderKey = "searchInCollection",
  searchScopeLabel,
  defaultSort = "featured",
  categoryParam = false,
}: {
  baseList: Product[];
  childCategories?: Category[];
  parentSlug?: string;
  activeSubcategorySlug?: string;
  searchPlaceholderKey?: TranslationKey;
  searchScopeLabel?: string;
  defaultSort?: SortValue;
  /** Offers only: honour ?cat=… marketing links as a category filter. */
  categoryParam?: boolean;
}) {
  const { L, brandName, categoryName, isAr, setFitment, t, waLink, whatsappReady } = useStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { params, update } = useListingParams(defaultSort);
  const { car, applyCar, guardCar } = useCarUrlSync(params, update);
  const linkMode = Boolean(activeSubcategorySlug);
  const search = useDebouncedParam(params.q, (q) => update({ q }));
  const query = search.value;
  const sort = params.sort;
  const [typesOpen, setTypesOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const smartToolbar = useSmartToolbar();
  const resetPage = () => setVisibleCount(24);

  const selectedSubcategory = linkMode
    ? ""
    : childCategories.some((child) => child.slug === params.subs[0])
      ? params.subs[0]
      : "";
  const activeSub = linkMode ? activeSubcategorySlug : selectedSubcategory;
  const activeCats = useMemo(() => (categoryParam ? params.cats : []), [categoryParam, params.cats]);

  const carAndSearch = useMemo(
    () =>
      baseList.filter(
        (product) =>
          productFitsCar(product, car) &&
          (activeCats.length === 0 || activeCats.includes(product.category)) &&
          productMatchesQuery(
            product,
            query,
            `${categoryName(product.category)} ${categoryName(product.subcategory || product.category)}`,
          ),
      ),
[activeCats, baseList, car, categoryName, query],
  );
  const list = useMemo(() => {
    const filtered = activeSub
      ? carAndSearch.filter((product) => product.subcategory === activeSub)
      : carAndSearch;
    return rankByQuery(
      sortProducts(filtered, sort, (p) => L(asRecord(p), "name")),
      query,
      categoryName,
    );
  }, [L, activeSub, carAndSearch, categoryName, query, sort]);

  const carLabel = car.brand
    ? [brandName(car.brand), car.model, car.year].filter(Boolean).join(" ")
    : "";
  const hasActiveFilters = Boolean(
    car.brand || query.trim() || selectedSubcategory || activeCats.length || sort !== defaultSort,
  );
  const clearAll = () => {
    search.syncLocal("");
    guardCar({});
    setFitment({});
    update({
      brand: "",
      model: "",
      year: "",
      cats: [],
      subs: [],
      q: "",
      sort: defaultSort,
      stock: false,
      max: 0,
    });
    resetPage();
  };
  const goShopAll = () => {
    guardCar({});
    setFitment({});
    router.push("/shop");
  };
  const goShopOffers = () => {
    guardCar({});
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
  // Sibling subcategory links keep car/search/sort; only the slug changes.
  const siblingHref = (slug: string) => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("sub");
    const queryString = next.toString();
    return `/collections/${slug}${queryString ? `?${queryString}` : ""}`;
  };
  const typeOptions = [
    {
      slug: "",
      label: t("allFloorMats"),
      count: tabCount(""),
      href: parentSlug ? siblingHref(parentSlug) : "",
    },
    ...childCategories.map((child) => ({
      slug: child.slug,
      label: L(asRecord(child), "name"),
      count: tabCount(child.slug),
      href: siblingHref(child.slug),
    })),
  ];
  const activeTypeSlug = activeSub;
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
          update({ subs: option.slug ? [option.slug] : [] });
          setTypesOpen(false);
          resetPage();
        }}
      >
        {content}
      </button>
    );
  };

  const chips: FilterChip[] = [
    ...activeCats.map((slug) => ({
      key: `cat-${slug}`,
      label: categoryName(slug),
      onRemove: () => {
        update({ cats: activeCats.filter((item) => item !== slug) });
        resetPage();
      },
    })),
    ...(selectedSubcategory
      ? [
          {
            key: `sub-${selectedSubcategory}`,
            label: categoryName(selectedSubcategory),
            onRemove: () => {
              update({ subs: [] });
              resetPage();
            },
          },
        ]
      : []),
    ...(query.trim()
      ? [
          {
            key: "q",
            label: `“${query.trim()}”`,
            onRemove: () => {
              search.reset("");
              resetPage();
            },
          },
        ]
      : []),
  ];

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
      <FitmentBar
        mode="filter"
        compact
        onApply={(next) => {
          applyCar(next);
          resetPage();
        }}
      />
      <div className={`listing-toolbar smart-toolbar ${smartToolbar.hidden ? "toolbar-hidden" : ""}`} {...smartToolbar.toolbarProps}>
        <ProductSearch
          className="search listing-search"
          placeholder={t(searchPlaceholderKey)}
          value={query}
          onChange={(next) => { search.setValue(next); resetPage(); }}
          scopeProducts={baseList.filter(
            (product) =>
              productFitsCar(product, car) &&
              (activeCats.length === 0 || activeCats.includes(product.category)) &&
              (!activeSub || product.subcategory === activeSub),
          )}
          scopeLabel={searchScopeLabel}
        />
        <SortSelect
          value={sort}
          onChange={(v) => {
            update({ sort: v });
            resetPage();
          }}
        />
        <p className="listing-count" aria-live="polite">
          {t("resultsCount", { n: list.length })}
        </p>
      </div>
      <ActiveFilterChips chips={chips} onClearAll={clearAll} />
      <div className="page-body listing-body">
        {list.length ? (
          <>
            <div
              className="listing-results"
              key={`${activeSub}|${car.brand || ""}|${car.model || ""}|${car.year || ""}|${query}|${sort}`}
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
            <h3>{car.brand ? t("noFitCollection") : t("noResults")}</h3>
            <p className="muted">{car.brand ? t("noFitCollectionHint") : t("noResultsHint")}</p>
            <div className="empty-actions">
              {car.brand ? (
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
                  {whatsappReady ? (
                    <a className="btn ghost" href={waHref} target="_blank" rel="noreferrer">
                      {t("confirmFitWa")}
                    </a>
                  ) : null}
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

/**
 * Shop All. Every filter lives in the URL (brand/model/year/cat/sub/q/
 * sort/stock/max), so a filtered link can be shared on WhatsApp and
 * refresh/back restore the same list. The saved car only seeds the URL
 * when the link itself carries no car.
 */
export function ShopPage() {
  const { L, categories, subcategories, categoryName, isAr, money, products, setFitment, store, t } =
    useStore();
  const router = useRouter();
  const { params, update } = useListingParams("featured");
  const { car, applyCar, guardCar } = useCarUrlSync(params, update);
  const search = useDebouncedParam(params.q, (q) => update({ q }));
  const query = search.value;
  const [visibleCount, setVisibleCount] = useState(24);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const smartToolbar = useSmartToolbar();
  const resetPage = () => setVisibleCount(24);

  useDocumentTitle(`${t("shopAll")} — ${store.settings.storeName}`);

  // A ?sub=… link without its parent ?cat=… still means that collection.
  const { validSubs, effectiveCats } = useMemo(() => {
    const validCats = params.cats.filter((slug) =>
      categories.some((category) => category.slug === slug),
    );
    const subs = params.subs.filter((slug) =>
      subcategories.some((category) => category.slug === slug),
    );
    const cats = [
      ...new Set([
        ...validCats,
        ...subs
          .map((slug) => subcategories.find((category) => category.slug === slug)?.parentSlug)
          .filter(Boolean) as string[],
      ]),
    ];
    return { validSubs: subs, effectiveCats: cats };
  }, [categories, params.cats, params.subs, subcategories]);
  const maxCeil = Math.max(...products.map((product) => product.price), 1000);
  const price = useDebouncedParam(params.max, (max) =>
    update({ max: max >= maxCeil ? 0 : max }),
  );
  const effectiveMax = price.value > 0 && price.value < maxCeil ? price.value : 0;

  const countBase = useMemo(
    () => products.filter((product) => productFitsCar(product, car)),
    [car, products],
  );

  const suggestionScope = useMemo(
    () =>
      countBase.filter(
        (product) =>
          (effectiveCats.length === 0 || effectiveCats.includes(product.category)) &&
          (validSubs.length === 0 || validSubs.includes(product.subcategory || "")) &&
          (!params.stock || product.stock > 0) &&
          (!effectiveMax || product.price <= effectiveMax),
      ),
[countBase, effectiveCats, validSubs, params.stock, effectiveMax],
  );

  const filtered = useMemo(() => {
    const list = suggestionScope.filter((product) =>
      productMatchesQuery(
        product,
        query,
        `${categoryName(product.category)} ${categoryName(product.subcategory || product.category)}`,
      ),
    );
    return rankByQuery(
      sortProducts(list, params.sort, (p) => L(asRecord(p), "name")),
      query,
      categoryName,
    );
  }, [L, categoryName, params.sort, query, suggestionScope]);

  const clearFilters = () => {
    search.syncLocal("");
    price.syncLocal(0);
    guardCar({});
    setFitment({});
    update({
      brand: "",
      model: "",
      year: "",
      cats: [],
      subs: [],
      q: "",
      sort: "featured",
      stock: false,
      max: 0,
    });
    resetPage();
  };

  const goShopAll = () => {
    search.syncLocal("");
    price.syncLocal(0);
    guardCar({});
    setFitment({});
    resetPage();
    router.push("/shop");
  };
  const goShopOffers = () => {
    guardCar({});
    setFitment({});
    router.push("/offers");
  };

  const toggleCat = (slug: string, checked: boolean) => {
    resetPage();
    if (checked) {
      update({ cats: [...new Set([...effectiveCats, slug])] });
    } else {
      update({
        cats: effectiveCats.filter((item) => item !== slug),
        subs: validSubs.filter(
          (sub) => subcategories.find((item) => item.slug === sub)?.parentSlug !== slug,
        ),
      });
    }
  };
  const toggleSub = (slug: string, checked: boolean) => {
    resetPage();
    update({
      cats: effectiveCats,
      subs: checked ? [...new Set([...validSubs, slug])] : validSubs.filter((item) => item !== slug),
    });
  };

  const panel = (
    <ListingFiltersPanel
      countBase={countBase}
      state={{
        cats: effectiveCats,
        subs: validSubs,
        stock: params.stock,
        max: Math.min(price.value, maxCeil),
      }}
      maxCeil={maxCeil}
      onToggleCat={toggleCat}
      onToggleSub={toggleSub}
      onStock={(checked) => {
        update({ stock: checked });
        resetPage();
      }}
      onMax={(value) => {
        price.setValue(value);
        resetPage();
      }}
      onClear={clearFilters}
    />
  );

  const chips: FilterChip[] = [
    ...effectiveCats.map((slug) => ({
      key: `cat-${slug}`,
      label: categoryName(slug),
      onRemove: () => toggleCat(slug, false),
    })),
    ...validSubs.map((slug) => ({
      key: `sub-${slug}`,
      label: categoryName(slug),
      onRemove: () => toggleSub(slug, false),
    })),
    ...(params.stock
      ? [
          {
            key: "stock",
            label: t("inStockOnly"),
            onRemove: () => {
              update({ stock: false });
              resetPage();
            },
          },
        ]
      : []),
    ...(params.max
      ? [
          {
            key: "max",
            label: `${t("maxPrice")}: ${money(params.max)}`,
            onRemove: () => {
              price.reset(0);
              resetPage();
            },
          },
        ]
      : []),
    ...(query.trim()
      ? [
          {
            key: "q",
            label: `“${query.trim()}”`,
            onRemove: () => {
              search.reset("");
              resetPage();
            },
          },
        ]
      : []),
  ];

  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("shop")}</span>
        <h1>{t("shopAll")}</h1>
      </div>
      <FitmentBar
        mode="filter"
        compact
        onApply={(next) => {
          applyCar(next);
          resetPage();
        }}
      />
      <div className="shop-layout">
        <aside className="filters">
          <h3 className="display">{t("filters")}</h3>
          {panel}
        </aside>
        <div>
          <div className={`shop-top smart-toolbar ${smartToolbar.hidden ? "toolbar-hidden" : ""}`} {...smartToolbar.toolbarProps}>
            <ProductSearch
              className="search"
              placeholder={t("searchPh")}
              value={query}
              onChange={(next) => { search.setValue(next); resetPage(); }}
              scopeProducts={suggestionScope}
              scopeLabel={isAr ? "الاقتراحات من كل المنتجات المناسبة لفلاترك" : "Suggestions match your current filters"}
            />
            <FiltersButton
              activeCount={
                effectiveCats.length + validSubs.length + (params.stock ? 1 : 0) + (params.max ? 1 : 0)
              }
              onClick={() => setFiltersOpen(true)}
            />
            <SortSelect
              value={params.sort}
              onChange={(v) => {
                update({ sort: v });
                resetPage();
              }}
            />
          </div>
          <p className="muted" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? t("product") : t("products")}
          </p>
          <ActiveFilterChips chips={chips} onClearAll={clearFilters} />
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
          ) : car.brand ? (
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
          )}
        </div>
      </div>
      <ListingFiltersSheet open={filtersOpen} onClose={() => setFiltersOpen(false)}>
        {panel}
      </ListingFiltersSheet>
    </div>
  );
}

/**
 * Brand page with the full Shop filter set (audit م2), counts taken
 * from this brand's products only, and the same URL sync as Shop.
 * A brand with no products yet is hidden from every list (store
 * provider), but a direct visit lands here on a useful empty state
 * with a WhatsApp ask instead of a dead end (recommendation 2).
 */
export function BrandPage({ slug }: { slug: string }) {
  const { L, brandBySlug, categories, subcategories, categoryName, isAr, money, products, setFitment, store, t, waLink } =
    useStore();
  const router = useRouter();
  const { params, update } = useListingParams("featured");
  const { car, applyCar, guardCar } = useCarUrlSync(params, update, slug);
  const search = useDebouncedParam(params.q, (q) => update({ q }));
  const query = search.value;
  const [logoFailed, setLogoFailed] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const smartToolbar = useSmartToolbar();
  const resetPage = () => setVisibleCount(24);
  const brand = brandBySlug(slug);

  const brandProducts = useMemo(
    () => products.filter((product) => productFitsCar(product, { brand: slug })),
    [products, slug],
  );
  const brandSpecificCount = brandProducts.filter((product) => !isUniversal(product)).length;
  const carList = useMemo(
    () => products.filter((product) => productFitsCar(product, car)),
    [car, products],
  );

  const { validSubs, effectiveCats } = useMemo(() => {
    const validCats = params.cats.filter((item) =>
      categories.some((category) => category.slug === item),
    );
    const subs = params.subs.filter((item) =>
      subcategories.some((category) => category.slug === item),
    );
    const cats = [
      ...new Set([
        ...validCats,
        ...subs
          .map((item) => subcategories.find((category) => category.slug === item)?.parentSlug)
          .filter(Boolean) as string[],
      ]),
    ];
    return { validSubs: subs, effectiveCats: cats };
  }, [categories, params.cats, params.subs, subcategories]);
  const maxCeil = Math.max(...brandProducts.map((product) => product.price), 1000);
  const price = useDebouncedParam(params.max, (max) =>
    update({ max: max >= maxCeil ? 0 : max }),
  );
  const effectiveMax = price.value > 0 && price.value < maxCeil ? price.value : 0;

  const filtered = useMemo(() => {
    const list = carList.filter(
      (product) =>
        (effectiveCats.length === 0 || effectiveCats.includes(product.category)) &&
        (validSubs.length === 0 || validSubs.includes(product.subcategory || "")) &&
        (!params.stock || product.stock > 0) &&
        (!effectiveMax || product.price <= effectiveMax) &&
        productMatchesQuery(
          product,
          query,
          `${categoryName(product.category)} ${categoryName(product.subcategory || product.category)}`,
        ),
    );
    return rankByQuery(
      sortProducts(list, params.sort, (p) => L(asRecord(p), "name")),
      query,
      categoryName,
    );
  }, [L, carList, categoryName, effectiveCats, validSubs, params.stock, params.sort, effectiveMax, query]);
  const specific = filtered.filter((product) => !isUniversal(product));
  const universal = filtered.filter((product) => isUniversal(product));

  useDocumentTitle(
    brand
      ? `${L(asRecord(brand), "name")} ${isAr ? "إكسسوارات" : "Accessories"} — ${store.settings.storeName}`
      : t("notFound"),
  );
  if (!brand || brand.hidden) return <NotFoundContent />;

  const brandNameText = L(asRecord(brand), "name");
  const isZeroBrand = brandSpecificCount === 0 && brandProducts.length === 0;

  const applyBarCar = (next: { brand?: string; model?: string; year?: string }) => {
    resetPage();
    if (next.brand && next.brand !== slug) {
      const queryString = new URLSearchParams();
      if (next.model) queryString.set("model", next.model);
      if (next.year) queryString.set("year", next.year);
      const suffix = queryString.toString();
      router.push(`/cars/${next.brand}${suffix ? `?${suffix}` : ""}`);
      return;
    }
    applyCar(next);
  };

  const clearFilters = () => {
    search.syncLocal("");
    price.syncLocal(0);
    guardCar({});
    setFitment({});
    update({
      model: "",
      year: "",
      cats: [],
      subs: [],
      q: "",
      sort: "featured",
      stock: false,
      max: 0,
    });
    resetPage();
  };

  const toggleCat = (item: string, checked: boolean) => {
    resetPage();
    if (checked) {
      update({ cats: [...new Set([...effectiveCats, item])] });
    } else {
      update({
        cats: effectiveCats.filter((cat) => cat !== item),
        subs: validSubs.filter(
          (sub) => subcategories.find((cat) => cat.slug === sub)?.parentSlug !== item,
        ),
      });
    }
  };
  const toggleSub = (item: string, checked: boolean) => {
    resetPage();
    update({
      cats: effectiveCats,
      subs: checked ? [...new Set([...validSubs, item])] : validSubs.filter((sub) => sub !== item),
    });
  };

  const panel = (
    <ListingFiltersPanel
      countBase={carList}
      state={{
        cats: effectiveCats,
        subs: validSubs,
        stock: params.stock,
        max: Math.min(price.value, maxCeil),
      }}
      maxCeil={maxCeil}
      onToggleCat={toggleCat}
      onToggleSub={toggleSub}
      onStock={(checked) => {
        update({ stock: checked });
        resetPage();
      }}
      onMax={(value) => {
        price.setValue(value);
        resetPage();
      }}
      onClear={clearFilters}
    />
  );

  const chips: FilterChip[] = [
    ...effectiveCats.map((item) => ({
      key: `cat-${item}`,
      label: categoryName(item),
      onRemove: () => toggleCat(item, false),
    })),
    ...validSubs.map((item) => ({
      key: `sub-${item}`,
      label: categoryName(item),
      onRemove: () => toggleSub(item, false),
    })),
    ...(params.stock
      ? [
          {
            key: "stock",
            label: t("inStockOnly"),
            onRemove: () => {
              update({ stock: false });
              resetPage();
            },
          },
        ]
      : []),
    ...(params.max
      ? [
          {
            key: "max",
            label: `${t("maxPrice")}: ${money(params.max)}`,
            onRemove: () => {
              price.reset(0);
              resetPage();
            },
          },
        ]
      : []),
    ...(query.trim()
      ? [
          {
            key: "q",
            label: `“${query.trim()}”`,
            onRemove: () => {
              search.reset("");
              resetPage();
            },
          },
        ]
      : []),
  ];

  const waAskHref = waLink(
    isAr
      ? `أهلًا AUTO ZONE، عايز أسأل عن قطع وإكسسوارات لعربية ${brandNameText}.`
      : `Hi AUTO ZONE, I want to ask about parts and accessories for my ${brandNameText}.`,
  );

  return (
    <div className="wrap">
      <nav className="crumbs">
        <Link href="/">{t("home")}</Link> / <Link href="/shop">{t("cars")}</Link> / {brandNameText}
      </nav>
      <div className="page-head brand-head">
        {brandLogo(brand) && !logoFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="brand-head-logo"
            src={assetPath(brandLogo(brand))}
            alt={`${brandNameText} logo`}
            style={brandLogo(brand).includes("jsdelivr") ? { filter: "invert(1)" } : undefined}
            onError={() => setLogoFailed(true)}
          />
        ) : null}
        <div>
          <span className="eyebrow">{isAr ? "إكسسوارات سيارات" : "Car Accessories"}</span>
          <h1>
            {brandNameText} {isAr ? "إكسسوارات" : "Accessories"}
          </h1>
          <p className="muted page-desc">
            {L(asRecord(brand), "desc")} {filtered.length} {t("products")}.
          </p>
        </div>
      </div>
      <FitmentBar initialBrand={slug} mode="filter" compact onApply={applyBarCar} />
      {isZeroBrand ? (
        <div className="empty listing-empty brand-zero-empty">
          <h3>{t("brandEmpty", { brand: brandNameText })}</h3>
          <p className="muted">{t("brandEmptyHint")}</p>
          <div className="empty-actions">
            <a className="btn" href={waAskHref} target="_blank" rel="noreferrer">
              {t("askBrandWa")}
            </a>
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                guardCar({});
                setFitment({});
                router.push("/shop");
              }}
            >
              {t("shopAllProducts")}
            </button>
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                guardCar({});
                setFitment({});
                router.push("/offers");
              }}
            >
              {t("shopOffers")}
            </button>
          </div>
        </div>
      ) : (
        <div className="shop-layout">
          <aside className="filters">
            <h3 className="display">{t("filters")}</h3>
            {panel}
          </aside>
          <div>
            <div className={`listing-toolbar smart-toolbar ${smartToolbar.hidden ? "toolbar-hidden" : ""}`} {...smartToolbar.toolbarProps}>
              <ProductSearch
                className="search listing-search"
                placeholder={t("searchInCollection")}
                value={query}
                onChange={(next) => { search.setValue(next); resetPage(); }}
                scopeProducts={carList}
                scopeLabel={isAr ? `الاقتراحات من منتجات ${brandNameText} المناسبة لاختيارك` : `Suggestions from ${brandNameText} products for your selection`}
              />
              <FiltersButton
                activeCount={
                  effectiveCats.length + validSubs.length + (params.stock ? 1 : 0) + (params.max ? 1 : 0)
                }
                onClick={() => setFiltersOpen(true)}
              />
              <SortSelect
                value={params.sort}
                onChange={(v) => {
                  update({ sort: v });
                  resetPage();
                }}
              />
              <p className="listing-count" aria-live="polite">
                {t("resultsCount", { n: filtered.length })}
              </p>
            </div>
            <ActiveFilterChips chips={chips} onClearAll={clearFilters} />
            <div className="page-body">
              {filtered.length ? (
                <>
                  {specific.length ? (
                    <>
                      <h2 className="fit-section-title">
                        {t("fitForBrand", { brand: brandNameText })}
                      </h2>
                      <ProductGrid products={specific.slice(0, visibleCount)} />
                    </>
                  ) : null}
                  {visibleCount < filtered.length ? (
                    <div className="load-more-row">
                      <button className="btn ghost" type="button" onClick={() => setVisibleCount((count) => count + 24)}>
                        {t("loadMore")} ({filtered.length - visibleCount})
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
              ) : carList.length === 0 ? (
                <div className="empty listing-empty">
                  <h3>{t("noFitResults")}</h3>
                  <p className="muted">{t("noFitHint")}</p>
                  <div className="empty-actions">
                    <button
                      className="btn"
                      type="button"
                      onClick={() => {
                        setFitment({ brand: slug });
                        applyCar({ brand: slug, model: "", year: "" });
                        resetPage();
                      }}
                    >
                      {t("tryAllModels")}
                    </button>
                    <a className="btn ghost" href={waAskHref} target="_blank" rel="noreferrer">
                      {t("askBrandWa")}
                    </a>
                    <button
                      className="btn ghost"
                      type="button"
                      onClick={() => {
                        guardCar({});
                        setFitment({});
                        router.push("/shop");
                      }}
                    >
                      {t("shopAllProducts")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="empty listing-empty">
                  <h3>{t("noResults")}</h3>
                  <p className="muted">{t("noResultsHint")}</p>
                  <div className="empty-actions">
                    <button className="btn" type="button" onClick={clearFilters}>
                      {t("clearAllFilters")}
                    </button>
                    <a className="btn ghost" href={waAskHref} target="_blank" rel="noreferrer">
                      {t("askBrandWa")}
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <ListingFiltersSheet open={filtersOpen} onClose={() => setFiltersOpen(false)}>
        {panel}
      </ListingFiltersSheet>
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
      <ListingDiscovery baseList={list} searchPlaceholderKey="searchOffers" searchScopeLabel={isAr ? "الاقتراحات من العروض بس" : "Suggestions from offers only"} defaultSort="discount" categoryParam />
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
