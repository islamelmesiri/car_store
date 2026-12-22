"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { assetPath } from "@/lib/store-data";
import { useStore } from "./store-provider";

const asRecord = (value: unknown) => value as Record<string, unknown>;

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
    shippingFee,
    store,
    t,
    toastMessage,
    waLink,
  } = useStore();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [brandQuery, setBrandQuery] = useState("");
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
  }, [setCartOpen, setLightbox]);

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

  const subtotal = cartSubtotal;
  const freeShippingPercent = Math.min(
    100,
    settings.freeShippingOver ? (subtotal / settings.freeShippingOver) * 100 : 100,
  );
  const social = settings.social || {};

  return (
    <>
      <div id="announce">{L(asRecord(settings), "announcement")}</div>
      <header id="nav">
        <div className="wrap nav-in">
          <button
            className="icon-btn burger"
            onClick={() => setMobileMenuOpen((value) => !value)}
            aria-label={t("menu")}
          >
            ☰
          </button>
          <Link className="logo" href="/" aria-label={settings.storeName}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={assetPath(settings.logo)} alt={settings.storeName} height={40} />
          </Link>
          <nav className="nav-links" aria-label="Main">
            <Link href="/shop">{t("shopAll")}</Link>
            <div className={`nav-item ${openMenu === "cars" ? "open" : ""}`}>
              <button
                onClick={() => setOpenMenu(openMenu === "cars" ? null : "cars")}
                aria-haspopup="true"
              >
                {t("cars")} ▾
              </button>
              <div className="dropdown wide">
                <input
                  placeholder={isAr ? "ابحث عن ماركة عربيتك…" : "Search your car brand…"}
                  value={brandQuery}
                  onChange={(event) => setBrandQuery(event.target.value)}
                  aria-label={t("search")}
                />
                <div className="brand-grid">
                  {brands
                    .filter((brand) => brand.name.toLowerCase().includes(brandQuery.toLowerCase()))
                    .map((brand) => (
                      <Link key={brand.slug} href={`/cars/${brand.slug}`}>
                        {L(asRecord(brand), "name")}
                      </Link>
                    ))}
                </div>
              </div>
            </div>
            <div className={`nav-item ${openMenu === "collections" ? "open" : ""}`}>
              <button
                onClick={() => setOpenMenu(openMenu === "collections" ? null : "collections")}
                aria-haspopup="true"
              >
                {t("collections")} ▾
              </button>
              <div className="dropdown">
                <div className="col-links">
                  {categories.map((category) => (
                    <Link key={category.slug} href={`/collections/${category.slug}`}>
                      {L(asRecord(category), "name")}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <Link href="/offers">{t("offers")}</Link>
            <Link href="/about">{t("about")}</Link>
            <Link href="/contact">{t("contact")}</Link>
          </nav>
          <div className="nav-actions">
            <button
              className="lang-btn"
              onClick={() => setLang(isAr ? "en" : "ar")}
              aria-label="Language"
            >
              {isAr ? "EN" : "عربي"}
            </button>
            <button className="icon-btn" onClick={() => setSearchOpen((value) => !value)} aria-label={t("search")}>
              ⌕
            </button>
            <button className="icon-btn" onClick={() => setCartOpen(true)} aria-label={t("cart")}>
              🛒<span className="cart-count">{cartCount}</span>
            </button>
          </div>
        </div>
        <div className={`search-bar ${searchOpen ? "open" : ""}`}>
          <div className="wrap">
            <form onSubmit={submitSearch}>
              <input
                ref={searchInputRef}
                value={globalQuery}
                onChange={(event) => setGlobalQuery(event.target.value)}
                placeholder={t("searchPh")}
                aria-label={t("search")}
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
            <div className="sub">
              {brands.map((brand) => (
                <Link key={brand.slug} href={`/cars/${brand.slug}`}>
                  {L(asRecord(brand), "name")}
                </Link>
              ))}
            </div>
          </details>
          <details>
            <summary>{t("collections")} ▾</summary>
            <div className="sub">
              {categories.map((category) => (
                <Link key={category.slug} href={`/collections/${category.slug}`}>
                  {L(asRecord(category), "name")}
                </Link>
              ))}
            </div>
          </details>
          <Link href="/offers">{t("offers")}</Link>
          <Link href="/about">{t("about")}</Link>
          <Link href="/contact">{t("contact")}</Link>
          <Link href="/faq">{t("faq")}</Link>
        </div>
      </header>

      <main id="app">{children}</main>

      <footer id="footer">
        <div className="wrap">
          <div className="foot-grid">
            <div>
              <Link className="logo" href="/">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={assetPath(settings.logo)} alt={settings.storeName} height={42} loading="lazy" />
              </Link>
              <p className="muted foot-about">
                {L(asRecord(settings), "tagline")} —{" "}
                {isAr
                  ? "حسب ماركة عربيتك أو التصنيف، توصيل لباب البيت."
                  : "by car brand or collection, delivered to your door."}
              </p>
              <div className="socials">
                {social.facebook ? (
                  <a href={social.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook">
                    f
                  </a>
                ) : null}
                {social.instagram ? (
                  <a href={social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
                    ◎
                  </a>
                ) : null}
                {social.tiktok ? (
                  <a href={social.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok">
                    ♪
                  </a>
                ) : null}
              </div>
            </div>
            <div>
              <h4>{t("shop")}</h4>
              <Link href="/shop">{t("shopAll")}</Link>
              <Link href="/offers">{t("offers")}</Link>
              {categories.slice(0, 4).map((category) => (
                <Link key={category.slug} href={`/collections/${category.slug}`}>
                  {L(asRecord(category), "name")}
                </Link>
              ))}
            </div>
            <div>
              <h4>{t("popularCars")}</h4>
              {brands
                .filter((brand) => brand.featured)
                .slice(0, 6)
                .map((brand) => (
                  <Link key={brand.slug} href={`/cars/${brand.slug}`}>
                    {L(asRecord(brand), "name")}
                  </Link>
                ))}
            </div>
            <div>
              <h4>{t("help")}</h4>
              <Link href="/faq">{t("faq")}</Link>
              <Link href="/policies/shipping">{t("shippingInfo")}</Link>
              <Link href="/policies/returns">{t("returns")}</Link>
              <Link href="/policies/warranty">{t("warranty")}</Link>
              <Link href="/policies/privacy">{t("privacy")}</Link>
              <Link href="/policies/terms">{t("terms")}</Link>
            </div>
            <div>
              <h4>{t("contact")}</h4>
              <a
                href={waLink(isAr ? "مرحباً AUTO ZONE، عندي استفسار" : "Hello AUTO ZONE, I have a question")}
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </a>
              <a href={`mailto:${settings.email}`}>{settings.email}</a>
              <p className="muted foot-contact">
                {settings.phone}
                <br />
                {L(asRecord(settings), "address")}
                <br />
                {t("workingHours")}: {L(asRecord(settings), "hours")}
                <br />
                {t("shipping")}: {L(asRecord(settings), "shippingDays")}
              </p>
            </div>
          </div>
          <div className="foot-bottom">
            <span>
              © {new Date().getFullYear()} {settings.storeName}.{" "}
              {isAr ? "كل الحقوق محفوظة." : "All rights reserved."}
            </span>
            <span>
              {t("codNote")} · <Link href="/admin">{t("admin")}</Link>
            </span>
          </div>
        </div>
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
          💬
        </a>
        <nav className="mobile-bottom" aria-label="Mobile">
          <Link href="/">
            <span>⌂</span>
            {t("home")}
          </Link>
          <Link href="/shop">
            <span>▦</span>
            {t("shop")}
          </Link>
          <button onClick={() => setSearchOpen((value) => !value)}>
            <span>⌕</span>
            {t("search")}
          </button>
          <button onClick={() => setCartOpen(true)}>
            <span>🛒</span>
            {t("cart")}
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
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={assetPath(product.images[0])} alt={name} loading="lazy" />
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
                      <button className="remove" onClick={() => removeLine(item.key)}>
                        {t("remove")}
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
            <button className="btn ghost block" onClick={orderWhatsApp}>
              {t("orderWa")}
            </button>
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
