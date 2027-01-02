"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { isRealSocialUrl } from "@/lib/contact-info";
import { assetPath } from "@/lib/store-data";
import { brandLogo } from "@/lib/brand-logos";
import { ProductImage, ProductSearch, QuickViewModal } from "./ui";
import { useStore } from "./store-provider";

const asRecord = (value: unknown) => value as Record<string, unknown>;
// اللوجو الافتراضي القديم يتبدل تلقائيًا بالجديد المقصوص؛ أي لوجو مخصص من الأدمن يفضل زي ما هو.
const resolveLogo = (logo: string) =>
  !logo || logo.includes("logo-horizontal-dark") ? "/assets/logo/logo-transparent-512.webp" : assetPath(logo);

const I = {
  menu: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>),
  search: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>),
  cart: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 4h2l2.4 11h10.4l2-8H7"/></svg>),
  home: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="m4 11 8-7 8 7v9h-6v-6H10v6H4z"/></svg>),
  shop: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>),
  wa: (<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M13.601 2.326A7.954 7.954 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.933 7.933 0 0 0 3.79.965h.003c4.368 0 7.926-3.558 7.93-7.93A7.898 7.898 0 0 0 13.6 2.326zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.557 6.557 0 0 1 4.66 1.931 6.557 6.557 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.1-1.372-.114-.198-.011-.304.088-.403.09-.09.197-.232.296-.346.1-.114.13-.198.198-.33.066-.13.033-.245-.017-.344-.05-.099-.445-1.076-.61-1.47-.16-.389-.323-.335-.445-.34h-.38c-.13 0-.35.05-.53.247-.18.198-.69.677-.69 1.654 0 .977.71 1.916.81 2.049.1.133 1.398 2.135 3.387 2.992.473.205.84.326 1.129.418.475.152.904.13 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.184-.133-.38-.232z"/></svg>),
  fb: (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 8h3V4h-3c-2.2 0-4 1.8-4 4v2H7v4h3v6h4v-6h3l1-4h-4V8Z"/></svg>),
  ig: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".8" fill="currentColor"/></svg>),
  heart: (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 20.5 4.7 13.2a4.9 4.9 0 0 1 0-7 4.8 4.8 0 0 1 6.8 0l.5.6.5-.6a4.8 4.8 0 0 1 6.8 0 4.9 4.9 0 0 1 0 7Z"/></svg>),
  tt: (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 4c.4 2.3 1.9 3.8 4.2 4v3c-1.6 0-3-.5-4.2-1.4v6.1A5.9 5.9 0 1 1 10.1 10c.3 0 .7 0 1 .1v3.2a2.8 2.8 0 1 0 1.9 2.6V4H16Z"/></svg>),
};


export function StoreChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    L,
    brands,
    cart,
    cartCount,
    cartOpen,
    cartSubtotal,
    categories,
    categoryName,
    favoritesCount,
    fitment,
    isAr,
    lightbox,
    money,
    orderWhatsApp,
    products,
    removeLine,
    setCartOpen,
    setLang,
    setLightbox,
    setQty,
    setQuickView,
    shippingFee,
    store,
    t,
    toastMessage,
    waLink,
    whatsappReady,
    emailReady,
    phoneReady,
  } = useStore();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileBrandQuery, setMobileBrandQuery] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const settings = store.settings;
  const isAdmin = pathname.startsWith("/admin");

  const [previousPathname, setPreviousPathname] = useState(pathname);
  if (pathname !== previousPathname) {
    setPreviousPathname(pathname);
    setOpenMenu(null);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setCartOpen(false);
  }

  useEffect(() => {
    if (searchOpen) window.setTimeout(() => searchInputRef.current?.focus(), 60);
  }, [searchOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCartOpen(false);
        setLightbox(null);
        setOpenMenu(null);
        setQuickView(null);
        setSearchOpen(false);
      }
    };
    const onClick = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest(".nav-item")) setOpenMenu(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onClick);
    };
  }, [setCartOpen, setLightbox, setQuickView]);

  useEffect(() => {
    if (isAdmin) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealItems = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    let observer: IntersectionObserver | undefined;
    if (!reduced && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) =>
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              observer?.unobserve(entry.target);
            }
          }),
        { threshold: 0.08 },
      );
      revealItems.forEach((item) => observer?.observe(item));
    } else {
      revealItems.forEach((item) => item.classList.add("in"));
    }

    const onScroll = () => {
      const hero = document.getElementById("hero-bg");
      if (hero && !reduced) {
        hero.style.transform = `translateY(${Math.min(window.scrollY * 0.18, 90)}px) scale(1.08)`;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [isAdmin, pathname, store, isAr]);

  if (isAdmin) return <>{children}</>;

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const query = globalQuery.trim();
    router.push(query ? `/shop?q=${encodeURIComponent(query)}` : "/shop");
  };

  // Support holds only the four help destinations; Privacy/Terms stay
  // footer-only, and About/Contact remain direct links (Eslam's call).
  const supportLinks = [
    {
      href: "/faq",
      label: t("faq"),
      hint: isAr ? "إجابات سريعة عن الطلب والتوصيل" : "Quick answers on ordering & delivery",
    },
    {
      href: "/policies/shipping",
      label: t("shippingInfo"),
      hint: isAr ? "مواعيد وتكلفة الشحن لكل المحافظات" : "Times & fees across all governorates",
    },
    {
      href: "/policies/returns",
      label: t("returnsExchange"),
      hint: isAr ? "استرجاع واستبدال خلال 14 يوم" : "Return or exchange within 14 days",
    },
    {
      href: "/policies/warranty",
      label: t("warranty"),
      hint: isAr ? "ضمان ضد عيوب الصناعة" : "Cover against manufacturing defects",
    },
  ];
  const subtotal = cartSubtotal;
  const freeShippingPercent = Math.min(
    100,
    settings.freeShippingOver ? (subtotal / settings.freeShippingOver) * 100 : 100,
  );
  const social = settings.social || {};
  return (
    <>
      <div id="announce" aria-label={L(asRecord(settings), "announcement")}>
        <div className="announce-track" aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} className="announce-item">
              {L(asRecord(settings), "announcement")}
              <span className="announce-dot">•</span>
            </span>
          ))}
        </div>
      </div>
      <header id="nav">
        <div className="wrap nav-in">
          <button
            className="icon-btn burger"
            onClick={() => setMobileMenuOpen((value) => !value)}
            aria-label={t("menu")}
            aria-expanded={mobileMenuOpen}
          >
            {I.menu}
          </button>
          <Link className="logo" href="/" aria-label={settings.storeName}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resolveLogo(settings.logo)} alt={settings.storeName} height={56} />
          </Link>
          <nav className="nav-links" aria-label="Main">
            <Link href="/shop">{t("shopAll")}</Link>
            <div className={`nav-item ${openMenu === "cars" ? "open" : ""}`}>
              <button
                onClick={() => setOpenMenu(openMenu === "cars" ? null : "cars")}
                aria-haspopup="true"
                aria-expanded={openMenu === "cars"}
              >
                {t("cars")} ▾
              </button>
              <div className="dropdown wide">
                <div className="brand-grid">
                  {brands.map((brand) => {
                    const logo = brandLogo(brand);
                    return (
                      <Link key={brand.slug} href={`/cars/${brand.slug}`}>
                        {logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={assetPath(logo)} alt="" loading="lazy" style={logo.includes("jsdelivr") ? { filter: "invert(1)" } : undefined} onError={(event) => { event.currentTarget.style.display = "none"; }} />
                        ) : null}
                        <span>{L(asRecord(brand), "name")}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className={`nav-item ${openMenu === "collections" ? "open" : ""}`}>
              <button
                onClick={() => setOpenMenu(openMenu === "collections" ? null : "collections")}
                aria-haspopup="true"
                aria-expanded={openMenu === "collections"}
              >
                {t("collections")} ▾
              </button>
              <div className="dropdown collections-dropdown">
                <div className="col-links">
                  {categories.map((category) => (
                    <Link key={category.slug} href={`/collections/${category.slug}`}>
                      {category.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={assetPath(category.image)} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} />
                      ) : null}
                      <span>{L(asRecord(category), "name")}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <Link href="/offers">{t("offers")}</Link>
            <div className={`nav-item ${openMenu === "support" ? "open" : ""}`}>
              <button
                onClick={() => setOpenMenu(openMenu === "support" ? null : "support")}
                aria-haspopup="true"
                aria-expanded={openMenu === "support"}
              >
                {t("support")} ▾
              </button>
              <div className="dropdown support-dropdown">
                <div className="col-links support-links">
                  {supportLinks.map((item) => (
                    <Link key={item.href} href={item.href}>
                      <span className="support-link-text">
                        <strong>{item.label}</strong>
                        <small>{item.hint}</small>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <Link href="/about">{t("about")}</Link>
            <Link href="/contact">{t("contact")}</Link>
          </nav>
          <div className="nav-actions">
            <button
              className="lang-btn"
              onClick={() => setLang(isAr ? "en" : "ar")}
              aria-label={isAr ? "اللغة الحالية عربي، التبديل إلى English" : "Current language English, switch to عربي"}
              aria-pressed={isAr}
              title={isAr ? "Switch to English" : "التبديل إلى عربي"}
            >
              <span>{isAr ? "عربي" : "EN"}</span>
              <svg className="lang-swap" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h13m-3.5-3.5L17 7l-3.5 3.5" />
                <path d="M20 17H7m3.5-3.5L7 17l3.5 3.5" />
              </svg>
            </button>
            <button className="icon-btn nav-duplicate" onClick={() => setSearchOpen((value) => !value)} aria-label={t("search")}>
              {I.search}
            </button>
            <Link className="icon-btn nav-duplicate" href="/favorites" aria-label={t("favorites")} data-fly-target="favorites">
              {I.heart}
              {favoritesCount ? <span className="cart-count">{favoritesCount}</span> : null}
            </Link>
            <button className="icon-btn nav-duplicate" onClick={() => setCartOpen(true)} aria-label={t("cart")} data-fly-target="cart">
              {I.cart}<span className="cart-count">{cartCount}</span>
            </button>
          </div>
        </div>
        <div className={`search-bar ${searchOpen ? "open" : ""}`}>
          <div className="wrap search-wrap">
            <form onSubmit={submitSearch} role="search">
              <ProductSearch
                key={searchOpen ? "search-open" : "search-closed"}
                autoOpen={searchOpen}
                inputRef={searchInputRef}
                className="search"
                placeholder={t("searchPh")}
                value={globalQuery}
                onChange={setGlobalQuery}
                scopeLabel={isAr ? "الاقتراحات من كل المنتجات" : "Suggestions from all products"}
                onApplyQuery={(term) => {
                  setGlobalQuery(term);
                  setSearchOpen(false);
                  router.push(`/shop?q=${encodeURIComponent(term)}`);
                }}
                onNavigate={() => setSearchOpen(false)}
              />
              <button className="btn" type="submit">
                {t("search")}
              </button>
            </form>
          </div>
        </div>
        <div className={`mobile-menu ${mobileMenuOpen ? "open" : ""}`}>
          <Link href="/shop">{t("shopAll")}</Link>
          <details>
            <summary>{t("cars")} ▾</summary>
            <div className="sub menu-compact">
              <input
                className="menu-brand-search"
                type="search"
                value={mobileBrandQuery}
                onChange={(event) => setMobileBrandQuery(event.target.value)}
                placeholder={isAr ? "ابحث عن براند…" : "Search brands…"}
                aria-label={isAr ? "ابحث عن براند" : "Search brands"}
              />
              <div className="menu-scroll menu-brand-grid">
                {brands
                  .filter((brand) => {
                    const query = mobileBrandQuery.trim().toLowerCase();
                    if (!query) return true;
                    const record = asRecord(brand);
                    return [record.name, record.nameAr, brand.slug]
                      .filter(Boolean)
                      .some((value) => String(value).toLowerCase().includes(query));
                  })
                  .map((brand) => {
                    const logo = brandLogo(brand);
                    return (
                      <Link key={brand.slug} href={`/cars/${brand.slug}`}>
                        {logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={assetPath(logo)} alt="" loading="lazy" style={logo.includes("jsdelivr") ? { filter: "invert(1)" } : undefined} onError={(event) => { event.currentTarget.style.display = "none"; }} />
                        ) : null}
                        <span>{L(asRecord(brand), "name")}</span>
                      </Link>
                    );
                  })}
              </div>
            </div>
          </details>
          <details>
            <summary>{t("collections")} ▾</summary>
            <div className="sub menu-compact">
              <div className="menu-scroll menu-collection-grid">
                {categories.map((category) => (
                  <Link key={category.slug} href={`/collections/${category.slug}`}>
                    {L(asRecord(category), "name")}
                  </Link>
                ))}
              </div>
            </div>
          </details>
          <Link href="/offers">{t("offers")}</Link>
          <details>
            <summary>{t("support")} ▾</summary>
            <div className="sub menu-compact">
              <div className="menu-collection-grid menu-support-grid">
                {supportLinks.map((item) => (
                  <Link key={item.href} href={item.href}>
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          </details>
          <Link href="/about">{t("about")}</Link>
          <Link href="/contact">{t("contact")}</Link>
        </div>
      </header>

      <main id="app">{children}</main>

      <footer id="footer">
        <div className="wrap">
          <div className="foot-grid">
            <div className="foot-brand">
              <Link className="logo" href="/">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={resolveLogo(settings.logo)} alt={settings.storeName} height={72} loading="lazy" />
              </Link>
              <p className="muted foot-about">
                {L(asRecord(settings), "tagline")} —{" "}
                {isAr
                  ? "حسب ماركة عربيتك أو التصنيف، توصيل لباب البيت."
                  : "by car brand or collection, delivered to your door."}
              </p>
              <div className="socials">
                {isRealSocialUrl(social.facebook) ? (
                  <a href={social.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook">
                    {I.fb}
                  </a>
                ) : null}
                {isRealSocialUrl(social.instagram) ? (
                  <a href={social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
                    {I.ig}
                  </a>
                ) : null}
                {isRealSocialUrl(social.tiktok) ? (
                  <a href={social.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok">
                    {I.tt}
                  </a>
                ) : null}
              </div>
            </div>
            <div className="foot-shop">
              <h4>{t("shop")}</h4>
              <Link href="/shop">{t("shopAll")}</Link>
              <Link href="/offers">{t("offers")}</Link>
              <Link href="/collections">{t("collections")}</Link>
              <Link href="/about">{t("about")}</Link>
              <Link href="/contact">{t("contact")}</Link>
            </div>
            <div className="foot-help">
              <h4>{t("help")}</h4>
              <Link href="/faq">{t("faq")}</Link>
              <Link href="/policies/shipping">{t("shippingInfo")}</Link>
              <Link href="/policies/returns">{t("returns")}</Link>
              <Link href="/policies/warranty">{t("warranty")}</Link>
              <Link href="/policies/privacy">{t("privacy")}</Link>
              <Link href="/policies/terms">{t("terms")}</Link>
            </div>
            <div className="foot-contact-col">
              <h4>{t("contact")}</h4>
              {whatsappReady ? (
                <a
                  href={waLink(isAr ? "مرحباً AUTO ZONE، عندي استفسار" : "Hello AUTO ZONE, I have a question")}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
              ) : null}
              {emailReady ? <a href={`mailto:${settings.email}`}>{settings.email}</a> : null}
              {(() => {
                const lines = [
                  phoneReady ? settings.phone : "",
                  L(asRecord(settings), "address"),
                  L(asRecord(settings), "hours")
                    ? `${t("workingHours")}: ${L(asRecord(settings), "hours")}`
                    : "",
                  L(asRecord(settings), "shippingDays")
                    ? `${t("shipping")}: ${L(asRecord(settings), "shippingDays")}`
                    : "",
                ].filter(Boolean);
                return lines.length ? (
                  <p className="muted foot-contact">
                    {lines.map((line, index) => (
                      <span key={index}>
                        {index ? <br /> : null}
                        {line}
                      </span>
                    ))}
                  </p>
                ) : null;
              })()}
            </div>
          </div>
          <div className="foot-bottom">
            <span>
              © {new Date().getFullYear()} {settings.storeName}.{" "}
              {isAr ? "كل الحقوق محفوظة." : "All rights reserved."}
            </span>
            <span>
              By{" "}
              <a
                href="https://www.instagram.com/islamelmesiri/"
                target="_blank"
                rel="noreferrer"
                className="credit-link"
              >
                islamelmesiri
              </a>
              {" · "}
              <Link href="/admin">{t("admin")}</Link>
            </span>
          </div>
        </div>
        {whatsappReady ? (
        <a
          className="wa-float"
          href={waLink(
            isAr
              ? "مرحباً AUTO ZONE، محتاج مساعدة في اختيار منتج لعربيتي"
              : "Hello AUTO ZONE, I need help choosing a product for my car",
          )}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp"
        >
          {I.wa}
        </a>
        ) : null}
        <nav className="mobile-bottom" aria-label="Mobile">
          <Link
            href="/"
            className={pathname === "/" ? "on" : ""}
            aria-current={pathname === "/" ? "page" : undefined}
          >
            <span className="mobile-bottom-icon">{I.home}</span>
            <span className="mobile-bottom-label">{t("home")}</span>
          </Link>
          <Link
            href="/collections"
            className={
              pathname.startsWith("/collections") ||
              pathname.startsWith("/shop") ||
              pathname.startsWith("/products") ||
              pathname.startsWith("/cars") ||
              pathname.startsWith("/offers")
                ? "on"
                : ""
            }
            aria-current={
              pathname.startsWith("/collections") ||
              pathname.startsWith("/shop") ||
              pathname.startsWith("/products") ||
              pathname.startsWith("/cars") ||
              pathname.startsWith("/offers")
                ? "page"
                : undefined
            }
          >
            <span className="mobile-bottom-icon">{I.shop}</span>
            <span className="mobile-bottom-label">{t("collections")}</span>
          </Link>
          <button
            type="button"
            className={`mobile-search ${searchOpen ? "on" : ""}`}
            onClick={() => setSearchOpen((value) => !value)}
            aria-expanded={searchOpen}
            aria-current={searchOpen ? "page" : undefined}
          >
            <span className="mobile-search-circle">{I.search}</span>
            <span className="mobile-bottom-label">{t("search")}</span>
          </button>
          <Link
            href="/favorites"
            className={pathname.startsWith("/favorites") ? "on" : ""}
            aria-current={pathname.startsWith("/favorites") ? "page" : undefined}
            data-fly-target="favorites"
          >
            <span className="mobile-bottom-icon">{I.heart}</span>
            <span className="mobile-bottom-label">{t("favorites")}</span>
            {favoritesCount ? <span className="cart-count">{favoritesCount}</span> : null}
          </Link>
          <button
            type="button"
            className={cartOpen || pathname.startsWith("/checkout") ? "on" : ""}
            onClick={() => setCartOpen(true)}
            aria-current={cartOpen || pathname.startsWith("/checkout") ? "page" : undefined}
            data-fly-target="cart"
          >
            <span className="mobile-bottom-icon">{I.cart}</span>
            <span className="mobile-bottom-label">{t("cart")}</span>
            <span className="cart-count">{cartCount}</span>
          </button>
        </nav>
      </footer>

      <div className={`overlay ${cartOpen ? "open" : ""}`} onClick={() => setCartOpen(false)} />
      <aside className={`drawer ${cartOpen ? "open" : ""}`} aria-label={t("cart")}>
        <div className="drawer-head">
          <h3 className="display">
            {t("yourCart")} ({cartCount})
          </h3>
          <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label={t("close")}>
            ✕
          </button>
        </div>
        <div className="drawer-body">
          {cart.length === 0 ? (
            <div className="empty">
              <h3>{t("emptyCart")}</h3>
              <p className="muted">{t("emptyCartHint")}</p>
              <br />
              <Link className="btn" href="/shop" onClick={() => setCartOpen(false)}>
                {t("shopAll")}
              </Link>
            </div>
          ) : (
            <>
              <p>
                {shippingFee === 0
                  ? t("freeShipDone")
                  : t("freeShipLeft", { x: money(settings.freeShippingOver - subtotal) })}
              </p>
              <div className="ship-bar">
                <i style={{ width: `${freeShippingPercent}%` }} />
              </div>
              {cart.map((item) => {
                const product = products.find((candidate) => candidate.id === item.id);
                if (!product) return null;
                const name = L(asRecord(product), "name");
                return (
                  <div className="cart-item" key={item.key}>
                    <ProductImage src={product.images[0]} alt={name} loading="lazy" />
                    <div>
                      <h4>{name}</h4>
                      {item.option ? <div className="muted small">{item.option}</div> : null}
                      <div className="price small-price">{money(product.price)}</div>
                      <div className="qty">
                        <button onClick={() => setQty(item.key, item.qty - 1)} aria-label="-">
                          −
                        </button>
                        <span>{item.qty}</span>
                        <button onClick={() => setQty(item.key, item.qty + 1)} aria-label="+">
                          +
                        </button>
                      </div>
                    </div>
                    <div className="cart-line-end">
                      <b>{money(product.price * item.qty)}</b>
                      <br />
                      <button
                        type="button"
                        className="remove cart-remove-x"
                        onClick={() => removeLine(item.key)}
                        aria-label={`${t("remove")}: ${name}`}
                        title={t("remove")}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
        {cart.length ? (
          <div className="drawer-foot">
            <div className="totals">
              <div>
                <span className="muted">{t("subtotal")}</span>
                <span>{money(subtotal)}</span>
              </div>
              <div>
                <span className="muted">{t("shipping")}</span>
                <span>{shippingFee === 0 ? t("free") : money(shippingFee)}</span>
              </div>
              <div className="grand">
                <span>{t("total")}</span>
                <span>{money(subtotal + shippingFee)}</span>
              </div>
            </div>
            <Link className="btn block" href="/checkout" onClick={() => setCartOpen(false)}>
              {t("checkout")}
            </Link>
            {whatsappReady ? (
              <button className="btn ghost block" onClick={orderWhatsApp}>
                {t("orderWa")}
              </button>
            ) : null}
          </div>
        ) : null}
      </aside>

      <div
        className={`lightbox ${lightbox ? "open" : ""}`}
        onClick={() => {
          setLightbox(null);
          setLightboxZoomed(false);
        }}
      >
        <button
          className="icon-btn lb-close"
          onClick={() => {
            setLightbox(null);
            setLightboxZoomed(false);
          }}
          aria-label={t("close")}
        >
          ✕
        </button>
        {lightbox ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={lightbox.src}
            alt={lightbox.alt}
            className={lightboxZoomed ? "zoomed" : ""}
            onClick={(event) => {
              event.stopPropagation();
              setLightboxZoomed((value) => !value);
            }}
          />
        ) : null}
      </div>

      <QuickViewModal />
      <div id="toast-root">
        {toastMessage ? (
          <div className="toast" role="status">
            {toastMessage}
          </div>
        ) : null}
      </div>
    </>
  );
}
