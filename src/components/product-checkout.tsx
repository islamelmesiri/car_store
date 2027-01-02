"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { trackWhatsAppClick } from "@/lib/analytics";
import { flyToTarget } from "@/lib/fly-animation";
import { normalizeEgyptianMobile } from "@/lib/phone";
import { assetPath, discount, fitBrands, isUniversal, relatedProducts } from "@/lib/store-data";
import { absoluteUrl } from "@/lib/site-url";
import { createSupabaseOrder, isSupabaseConfigured } from "@/lib/supabase";
import {
  readLocalJSON,
  safeSetLocalStorage,
  useHydrated,
  useLocalStorageJSON,
  validateLastOrder,
  validateOrders,
  validateRecent,
} from "@/lib/use-local-storage";
import type { LocalOrder } from "@/types/store";
import { NotFoundContent } from "./home-shop";
import { useDocumentTitle, useStore } from "./store-provider";
import {
  FavoriteButton,
  FitmentNote,
  ProductDisplayHeading,
  ProductGrid,
  ProductImage,
  StockLabel,
} from "./ui";

const asRecord = (value: unknown) => value as Record<string, unknown>;

export function ProductPage({ slug }: { slug: string }) {
  return <ProductDetails key={slug} slug={slug} />;
}

function ProductDetails({ slug }: { slug: string }) {
  const {
    L,
    addToCart,
    brands,
    categoryName,
    fitment,
    isAr,
    money,
    productBySlug,
    products,
    setCartOpen,
    setLightbox,
    store,
    t,
    waLink,
    whatsappReady,
  } = useStore();
  const router = useRouter();
  const product = productBySlug(slug);
  const [qty, setQty] = useState(1);
  const [option, setOption] = useState(
    product && (product.options?.length || 0) === 1 ? product.options[0] : "",
  );
  const [optionError, setOptionError] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [mainBuyPassed, setMainBuyPassed] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const mainBuyRef = useRef<HTMLDivElement | null>(null);
  const showStickyAdd = mainBuyPassed && !footerVisible;

  useEffect(() => {
    const mainBuy = mainBuyRef.current;
    const footer = document.getElementById("footer");
    if (!mainBuy || !footer) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === mainBuy) {
            // The floating bar belongs only after the real buy row has moved
            // above the viewport. If it is visible, or still below the fold,
            // the customer has not passed it yet.
            setMainBuyPassed(
              !entry.isIntersecting && entry.boundingClientRect.top < 0,
            );
          } else if (entry.target === footer) {
            setFooterVisible(entry.isIntersecting);
          }
        }
      },
      { threshold: 0 },
    );

    observer.observe(mainBuy);
    observer.observe(footer);
    return () => observer.disconnect();
  }, [product?.id]);

  useDocumentTitle(
    product ? `${L(asRecord(product), "name")} — ${store.settings.storeName}` : t("notFound"),
  );

  useEffect(() => {
    if (!product) return;
    const recent = readLocalJSON("za_recent", [], validateRecent).filter(
      (id) => id !== product.id,
    );
    recent.unshift(product.id);
    safeSetLocalStorage("za_recent", JSON.stringify(recent.slice(0, 8)));
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!product) return <NotFoundContent />;

  const off = discount(product);
  const relatedResult = relatedProducts(product, products, fitment, 4);
  const related = relatedResult.products;
  const compatibleBrands = fitBrands(product).includes("all")
    ? brands
    : brands.filter((brand) => fitBrands(product).includes(brand.slug));
  const fit = product.fitment;
  const name = L(asRecord(product), "name");
  const needsOption = (product.options?.length || 0) > 1 && !option;
  const tryAdd = (animate = true, source?: HTMLElement) => {
    if (needsOption) {
      setOptionError(true);
      document.querySelector(".opts")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    const added = addToCart(product.id, qty, option, false);
    if (!added) return false;
    if (animate && source) {
      flyToTarget({ kind: "cart", source, imageSrc: assetPath(product.images[0]) });
    }
    return true;
  };
  const currentImage = assetPath(product.images[imageIndex] || product.images[0]);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    url: absoluteUrl(`/products/${product.slug}`),
    description: L(asRecord(product), "desc"),
    image: product.images.map((image) => absoluteUrl(assetPath(image))),
    sku: product.id,
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: store.settings.currency,
      price: product.price,
      availability:
        product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="wrap">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <nav className="crumbs">
        <Link href="/">{t("home")}</Link> / <Link href="/shop">{t("shop")}</Link> /{" "}
        <Link href={`/collections/${product.subcategory || product.category}`}>{categoryName(product.subcategory || product.category)}</Link> / {name}
      </nav>
      <div className="product-layout">
        <div>
          <button
            className="gallery-main"
            onClick={() => setLightbox({ src: currentImage, alt: name })}
            aria-label={t("zoom")}
          >
            <ProductImage src={currentImage} alt={name} />
          </button>
          <div className="thumbs">
            {product.images.map((src, index) => (
              <button
                key={`${src}-${index}`}
                className={index === imageIndex ? "on" : ""}
                onClick={() => setImageIndex(index)}
                aria-label={String(index + 1)}
              >
                <ProductImage src={src} alt="" loading="lazy" />
              </button>
            ))}
          </div>
          <p className="muted small">{t("zoom")}</p>
        </div>
        <div>
          <ProductDisplayHeading
            product={product}
            headingLevel={1}
            className="product-page-heading"
          />
          <div className="price product-price">
            <span className="price-current">{money(product.price)}</span>
            {product.compareAt > product.price ? <s className="price-old">{money(product.compareAt)}</s> : null}
            {off ? (
              <span className="save-badge">
                {isAr ? "وفّر" : "Save"} {money(product.compareAt - product.price)} ({off}%)
              </span>
            ) : null}
          </div>
          <p className="stock-line"><StockLabel product={product} /></p>
          <p className="muted small cod-line">
            💵 {t("codShort")}
            {store.settings.freeShippingOver > 0
              ? ` · 🚚 ${t("freeShipOver", { x: money(store.settings.freeShippingOver) })}`
              : ""}
          </p>
          <FitmentNote product={product} />
          {product.options?.length ? (
            <>
              <h4 className="opt-title">{t("option")}</h4>
              <div className={`opts ${optionError ? "opts-error" : ""}`}>
                {product.options.map((item) => (
                  <button
                    key={item}
                    className={`opt ${item === option ? "on" : ""}`}
                    aria-pressed={item === option}
                    onClick={() => { setOption(item); setOptionError(false); }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              {optionError ? <div id="co-name-err" role="alert" className="err" style={{ display: "block" }}>{t("chooseOption")}</div> : null}
            </>
          ) : null}
          <h4>{t("quantity")}</h4>
          <div className="qty qty-lg">
            <button onClick={() => setQty((value) => Math.max(1, value - 1))} aria-label="-">
              −
            </button>
            <span>{qty}</span>
            <button
              onClick={() => setQty((value) => Math.min(value + 1, Math.max(product.stock, 1)))}
              aria-label="+"
            >
              +
            </button>
          </div>
          <div className="buy-row" ref={mainBuyRef}>
            <button
              className="btn"
              disabled={product.stock <= 0}
              onClick={(event) => tryAdd(true, event.currentTarget)}
            >
              {product.stock <= 0 ? t("soldOut") : t("addToCart")}
            </button>
            <FavoriteButton product={product} className="buy-fav" />
            <button
              className="btn ghost"
              disabled={product.stock <= 0}
              onClick={() => {
                if (tryAdd(false)) {
                  setCartOpen(false);
                  router.push("/checkout");
                }
              }}
            >
              {t("buyNow")}
            </button>
          </div>
          <div className="product-accordions">
            <details className="faq-item product-accordion" open>
              <summary>{t("description")}</summary>
              <p className="muted">{L(asRecord(product), "desc")}</p>
            </details>
            <details className="faq-item product-accordion">
              <summary>{t("specs")}</summary>
          <table className="specs">
            <tbody>
              {(product.specs || []).map((spec, index) => (
                <tr key={index}>
                  <td>{isAr ? spec.kAr : spec.kEn}</td>
                  <td>{isAr ? spec.vAr : spec.vEn}</td>
                </tr>
              ))}
              <tr>
                <td>{t("fitYear")}</td>
                <td>
                  {fit?.yearFrom || 2015} – {fit?.yearTo || 2026}
                </td>
              </tr>
              {fit?.models?.length ? (
                <tr>
                  <td>{t("fitModel")}</td>
                  <td>{fit.models.join("، ")}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
            </details>
            <details className="faq-item product-accordion">
              <summary>{t("compatible")}</summary>
          {isUniversal(product) ? (
            <p className="fit-badge">{t("universalFit")}</p>
          ) : fit?.entries?.length ? (
            <table className="specs">
              <tbody>
                {fit.entries.map((entry, index) => {
                  const entryBrand = brands.find((brand) => brand.slug === entry.brand);
                  return (
                    <tr key={`${entry.brand}-${index}`}>
                      <td>
                        <Link href={`/cars/${entry.brand}`}>
                          {entryBrand ? L(asRecord(entryBrand), "name") : entry.brand}
                        </Link>
                      </td>
                      <td>
                        {entry.models?.length ? entry.models.join("، ") : t("allModels")} ·{" "}
                        {entry.yearFrom} – {entry.yearTo}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="compat">
              {compatibleBrands.map((brand) => (
                <Link key={brand.slug} href={`/cars/${brand.slug}`}>
                  {L(asRecord(brand), "name")}
                </Link>
              ))}
            </div>
          )}
            </details>
            <details className="faq-item product-accordion">
              <summary>{t("shippingReturns")}</summary>
              <p className="muted">
                🚚 {t("shipping")}: {L(asRecord(store.settings), "shippingDays")} · 💵 {t("codNote")} · ↩️{" "}
                {isAr ? "استرجاع خلال 14 يوم" : "14-day returns"}
              </p>
            </details>
          </div>
      {whatsappReady ? (
      <div className="product-help-final product-help-under-details">
        <a
          className="help-link"
          href={waLink(
            isAr
              ? `مرحباً AUTO ZONE، محتاج مساعدة أو عايز أأكد إن «${name}» يناسب عربيتي (الماركة/الموديل/السنة): `
              : `Hello AUTO ZONE, I need help or want to confirm "${name}" fits my car (brand/model/year): `,
          )}
          target="_blank"
          rel="noopener noreferrer"
        >
          💬 {t("productHelpWa")}
        </a>
      </div>
      ) : null}
        </div>
      </div>
      <div
        className={`sticky-add ${showStickyAdd ? "show" : ""}`}
        aria-hidden={!showStickyAdd}
        inert={!showStickyAdd}
      >
        <div className="sticky-price">
          <b>{money(product.price)}</b>
          {product.compareAt > product.price ? <s>{money(product.compareAt)}</s> : null}
        </div>
        <FavoriteButton product={product} className="buy-fav" />
        <button className="btn" disabled={product.stock <= 0} onClick={(event) => tryAdd(true, event.currentTarget)}>
          {product.stock <= 0 ? t("soldOut") : t("addToCart")}
        </button>
      </div>
      {related.length || relatedResult.carKnown ? (
        <section className="page-body related-section">
          <div className="section-head related-head">
            <h2>{relatedResult.carKnown ? t("completeCarSetup") : t("related")}</h2>
            {relatedResult.carKnown ? (
              <Link
                className="btn ghost related-shop-all"
                href={`/shop?brand=${encodeURIComponent(relatedResult.car.brand || "")}${relatedResult.car.model ? `&model=${encodeURIComponent(relatedResult.car.model)}` : ""}${relatedResult.car.year ? `&year=${encodeURIComponent(relatedResult.car.year)}` : ""}`}
              >
                {t("shopAllForCar")}
                <span aria-hidden="true">{isAr ? "←" : "→"}</span>
              </Link>
            ) : null}
          </div>
          {related.length ? <ProductGrid products={related} /> : null}
        </section>
      ) : null}
    </div>
  );
}

const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "الدقهلية", "الشرقية", "الغربية", "المنوفية",
  "القليوبية", "البحيرة", "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا",
  "الأقصر", "أسوان", "بورسعيد", "الإسماعيلية", "السويس", "دمياط", "كفر الشيخ",
  "مطروح", "البحر الأحمر", "شمال سيناء", "جنوب سيناء", "الوادي الجديد", "أخرى",
];

export function CheckoutPage() {
  const { fitment } = useStore();
  return (
    <CheckoutForm
      key={`${fitment.brand || ""}|${fitment.model || ""}|${fitment.year || ""}`}
    />
  );
}

function CheckoutForm() {
  const {
    L,
    brandBySlug,
    brandName,
    brands,
    cart,
    cartLines,
    cartSubtotal,
    clearCart,
    fitment,
    isAr,
    money,
    orderWhatsApp,
    products,
    shippingFee,
    store,
    t,
    toast,
    waLink,
    whatsappReady,
  } = useStore();
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [address, setAddress] = useState("");
  const [carBrand, setCarBrand] = useState(fitment.brand || "");
  const [carModel, setCarModel] = useState(fitment.model || "");
  const [carYear, setCarYear] = useState(fitment.year || "");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [placingOrder, setPlacingOrder] = useState(false);
  // Synchronous re-entry guard (audit م9): state alone cannot stop a
  // double Enter/click in the same tick from registering two orders.
  const placingRef = useRef(false);

  useDocumentTitle(`${t("checkoutTitle")} — ${store.settings.storeName}`);

  const selectedBrand = brandBySlug(carBrand);
  const total = cartSubtotal + shippingFee;
  const carLabel = [carBrand ? brandName(carBrand) : "", carModel, carYear]
    .filter(Boolean)
    .join(" ");

  const confirmSizeWhatsApp = () => {
    const message = isAr
      ? `مرحباً AUTO ZONE، عايز أأكد مقاس/توافق المنتجات دي مع عربيتي${carLabel ? ` (${carLabel})` : ""}:\n${cartLines().join("\n")}`
      : `Hello AUTO ZONE, I want to confirm the size/fitment of these items for my car${carLabel ? ` (${carLabel})` : ""}:\n${cartLines().join("\n")}`;
    const link = waLink(message);
    if (!link) return;
    trackWhatsAppClick(window.location.pathname);
    const opened = window.open(link, "_blank", "noopener,noreferrer");
    if (!opened) toast(t("waBlocked"));
  };

  const placeOrder = async (event: FormEvent) => {
    event.preventDefault();
    if (placingRef.current) return;

    // Egyptian phone normalization before validation/storage (م8):
    // spaces, dashes, Arabic digits, +20/0020 all become 01xxxxxxxxx.
    const normalizedPhone = normalizeEgyptianMobile(phone);
    const checks = {
      name: name.trim().length >= 3,
      phone: Boolean(normalizedPhone),
      governorate: Boolean(governorate),
      address: address.trim().length >= 8,
    };
    setErrors({
      name: !checks.name,
      phone: !checks.phone,
      governorate: !checks.governorate,
      address: !checks.address,
    });
    if (!Object.values(checks).every(Boolean) || !normalizedPhone) {
      toast(t("checkFields"));
      return;
    }
    // The cart from the provider is already purified of deleted/hidden/
    // sold-out lines; an empty result here means nothing is orderable.
    if (!cart.length) {
      toast(t("emptyCart"));
      return;
    }
    if (!isSupabaseConfigured && !whatsappReady) {
      toast(t("contactWaSoon"));
      return;
    }

    placingRef.current = true;
    setPlacingOrder(true);
    setPhone(normalizedPhone);

    // Pre-open the WhatsApp tab inside the click gesture, before any
    // await — window.open after an await is what popup blockers kill.
    const waWindow = whatsappReady ? window.open("about:blank", "_blank") : null;
    if (waWindow) waWindow.opener = null;

    const car = carLabel;
    let orderNo = `AZ-${Date.now().toString().slice(-6)}`;
    let orderSubtotal = cartSubtotal;
    let orderShippingFee = shippingFee;
    let orderTotal = total;
    let orderLines = cartLines();
    let registered = false;
    let registrationFailed = false;

    if (isSupabaseConfigured) {
      try {
        const created = await createSupabaseOrder({
          customerName: name.trim(),
          phone: normalizedPhone,
          governorate,
          address: address.trim(),
          notes: notes.trim(),
          carBrand: carBrand ? brandName(carBrand) : "",
          carModel,
          carYear: carYear ? Number(carYear) : null,
          items: cart.map((item) => ({ id: item.id, qty: item.qty, option: item.option })),
        });
        orderNo = created.order_number;
        orderSubtotal = Number(created.subtotal);
        orderShippingFee = Number(created.shipping_fee);
        orderTotal = Number(created.total);
        orderLines = created.items.map(
          (item) =>
            `• ${isAr ? item.nameAr || item.name : item.name}${item.option ? ` (${item.option})` : ""} × ${item.quantity} = ${money(Number(item.line_total))}`,
        );
        registered = true;
      } catch {
        // The order must not die with the registration (م9): fall back
        // to a direct WhatsApp order and tell both sides it is one.
        registrationFailed = true;
      }
    }

    if (!registered && !whatsappReady) {
      // Registration failed and there is no real WhatsApp to fall back
      // to: keep the cart and form intact instead of a fake success.
      if (waWindow && !waWindow.closed) waWindow.close();
      placingRef.current = false;
      setPlacingOrder(false);
      toast(t("contactWaSoon"));
      return;
    }

    const totalText = money(orderTotal);
    const fallbackNote = registered
      ? ""
      : `\n⚠️ ${isAr ? "طلب واتساب مباشر (غير مسجل في لوحة التحكم)" : "Direct WhatsApp order (not registered in the dashboard)"}`;
    const message = `${isAr ? "طلب جديد" : "New order"} ${orderNo} ${isAr ? "من" : "from"} ${store.settings.storeName} (${isAr ? "دفع عند الاستلام" : "COD"}):\n${orderLines.join("\n")}\n${t("subtotal")}: ${money(orderSubtotal)}\n${t("shipping")}: ${orderShippingFee === 0 ? t("free") : money(orderShippingFee)}\n${t("totalCod")}: ${totalText}\n---\n${t("fullName")}: ${name.trim()}\n${t("phone")}: ${normalizedPhone}\n${t("governorate")}: ${governorate}\n${t("address")}: ${address.trim()}${car ? `\n${isAr ? "السيارة" : "Car"}: ${car}` : ""}${notes.trim() ? `\n${t("notes")}: ${notes.trim()}` : ""}${fallbackNote}`;
    const link = waLink(message);

    let waOpened = false;
    if (link) {
      trackWhatsAppClick(window.location.pathname);
      if (waWindow && !waWindow.closed) {
        waWindow.location.href = link;
        waOpened = true;
      } else {
        waOpened = Boolean(window.open(link, "_blank", "noopener,noreferrer"));
      }
    } else if (waWindow && !waWindow.closed) {
      waWindow.close();
    }

    const order: LocalOrder = {
      orderNo,
      name: name.trim(),
      phone: normalizedPhone,
      gov: governorate,
      address: address.trim(),
      car,
      notes: notes.trim(),
      total: totalText,
      summary: message,
      waLink: link,
      items: orderLines,
      at: new Date().toISOString(),
      waOpened,
      registered,
    };
    const orders = readLocalJSON("az_orders", [], validateOrders);
    orders.push(order);
    safeSetLocalStorage("az_orders", JSON.stringify(orders.slice(-10)));
    safeSetLocalStorage("az_last_order", JSON.stringify(order));

    if (registrationFailed) toast(t("orderWaFallback"));
    else if (link && !waOpened) toast(t("waBlocked"));
    clearCart();
    router.push("/order-success");
  };

  if (!cart.length) {
    return (
      <div className="wrap">
        <div className="empty page-empty">
          <h1 className="display">{t("checkoutTitle")}</h1>
          <h3>{t("emptyCart")}</h3>
          <p className="muted">{t("emptyCartHint")}</p>
          <br />
          <Link className="btn" href="/shop">
            {t("shopAll")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("checkoutTitle")}</span>
        <h1>{t("checkoutTitle")}</h1>
      </div>
      <div className="two-col">
        <form className="panel" onSubmit={placeOrder} noValidate>
          <h3 className="display panel-title">{t("deliveryData")}</h3>
          <div className="field">
            <label htmlFor="co-name">{t("fullName")} *</label>
            <input
              id="co-name" aria-invalid={errors.name || undefined} aria-describedby="co-name-err"
              autoComplete="name"
              placeholder={isAr ? "مثال: أحمد محمد" : "e.g. Ahmed Mohamed"}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <div id="co-name-err" role="alert" className="err" style={{ display: errors.name ? "block" : "none" }}>
              {t("errName")}
            </div>
          </div>
          <div className="field">
            <label htmlFor="co-phone">{t("phone")} *</label>
            <input
              id="co-phone" aria-invalid={errors.phone || undefined} aria-describedby="co-phone-err"
              autoComplete="tel"
              placeholder="01xxxxxxxxx"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              onBlur={() => {
                const normalized = normalizeEgyptianMobile(phone);
                if (normalized) setPhone(normalized);
              }}
            />
            <div id="co-phone-err" role="alert" className="err" style={{ display: errors.phone ? "block" : "none" }}>
              {t("errPhone")}
            </div>
          </div>
          <div className="field">
            <label htmlFor="co-gov">{t("governorate")} *</label>
            <select id="co-gov" aria-invalid={errors.governorate || undefined} aria-describedby="co-gov-err" value={governorate} onChange={(event) => setGovernorate(event.target.value)}>
              <option value="">{t("choose")}</option>
              {GOVERNORATES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <div id="co-gov-err" role="alert" className="err" style={{ display: errors.governorate ? "block" : "none" }}>
              {t("errGov")}
            </div>
          </div>
          <div className="field">
            <label htmlFor="co-address">{t("address")} *</label>
            <textarea
              id="co-address" aria-invalid={errors.address || undefined} aria-describedby="co-address-err"
              rows={2}
              autoComplete="street-address"
              placeholder={isAr ? "الشارع، رقم العمارة، علامة مميزة" : "Street, building, landmark"}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
            <div id="co-address-err" role="alert" className="err" style={{ display: errors.address ? "block" : "none" }}>
              {t("errAddress")}
            </div>
          </div>
          <h4 className="opt-title">{t("carInfo")}</h4>
          {/* Fitment confirmation (recommendation 1): one clear line the
              customer can correct with the selects below, plus a direct
              WhatsApp size-confirmation shortcut. */}
          <p className="muted small" aria-live="polite">
            {carLabel ? `🚗 ${t("yourCarIs", { car: carLabel })}` : t("yourCarNone")}
          </p>
          <div className="fit-grid checkout-car">
            <div>
              <label htmlFor="co-brand">{t("fitBrand")}</label>
              <select
                id="co-brand"
                value={carBrand}
                onChange={(event) => {
                  setCarBrand(event.target.value);
                  setCarModel("");
                }}
              >
                <option value="">{t("choose")}</option>
                {brands.map((brand) => (
                  <option key={brand.slug} value={brand.slug}>
                    {L(asRecord(brand), "name")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="co-model">{t("fitModel")}</label>
              <select id="co-model" value={carModel} onChange={(event) => setCarModel(event.target.value)}>
                <option value="">{t("allModels")}</option>
                {(selectedBrand?.models || []).map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="co-year">{t("fitYear")}</label>
              <input
                id="co-year"
                type="number"
                min={1990}
                max={2027}
                value={carYear}
                placeholder="2022"
                onChange={(event) => setCarYear(event.target.value)}
              />
            </div>
          </div>
          {whatsappReady ? (
            <button
              className="btn ghost block"
              type="button"
              onClick={confirmSizeWhatsApp}
              disabled={placingOrder}
            >
              💬 {t("confirmSizeWa")}
            </button>
          ) : null}
          <div className="field">
            <label htmlFor="co-notes">{t("notes")}</label>
            <textarea id="co-notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
          <p className="cod-note">💵 {t("codNote")}</p>
          <button className="btn block" type="submit" disabled={placingOrder}>
            {placingOrder ? t("loading") : `${t("placeOrder")} — ${money(total)}`}
          </button>
          {whatsappReady ? (
            <button
              className="btn ghost block"
              type="button"
              onClick={orderWhatsApp}
              disabled={placingOrder}
            >
              {t("orderWa")}
            </button>
          ) : null}
        </form>
        <aside className="panel">
          <h3 className="display panel-title">{t("orderSummary")}</h3>
          {cart.map((item) => {
            const product = products.find((candidate) => candidate.id === item.id);
            if (!product) return null;
            return (
              <div className="summary-line" key={item.key}>
                <span>
                  {L(asRecord(product), "name")}
                  {item.option ? <small className="muted"> ({item.option})</small> : null} × {item.qty}
                </span>
                <b>{money(product.price * item.qty)}</b>
              </div>
            );
          })}
          <div className="totals totals-mt">
            <div>
              <span className="muted">{t("subtotal")}</span>
              <span>{money(cartSubtotal)}</span>
            </div>
            <div>
              <span className="muted">{t("shipping")}</span>
              <span>{shippingFee === 0 ? t("free") : money(shippingFee)}</span>
            </div>
            <div className="grand">
              <span>{t("totalCod")}</span>
              <span>{money(total)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function OrderSuccessPage() {
  const { store, t, toast, whatsappReady } = useStore();
  const hydrated = useHydrated();
  const order = useLocalStorageJSON<LocalOrder | null>("az_last_order", null, validateLastOrder);
  useDocumentTitle(`${t("orderReady")} — ${store.settings.storeName}`);

  const copySummary = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.summary);
      toast(t("copied"));
    } catch {
      toast(t("waBlocked"));
    }
  };

  if (!hydrated) {
    return (
      <div className="wrap" style={{ padding: "40px 24px" }}>
        <div className="skeleton" />
      </div>
    );
  }
  if (!order) return <NotFoundContent />;

  return (
    <div className="wrap">
      <div className="success">
        <div className="big">✅</div>
        <h1 className="display success-title">{t("orderReady")}</h1>
        <p className="muted success-hint">
          {t("orderNo")}: <b className="white">{order.orderNo}</b> · {t("totalCod")}:{" "}
          <b className="white">{order.total}</b>
          <br />
          {order.waOpened === false && whatsappReady && order.waLink
            ? t("orderReadyWaBlockedHint")
            : t("orderReadyHint")}
        </p>
        <div className="success-actions">
          {whatsappReady && order.waLink ? (
            <a className="btn" href={order.waLink} target="_blank" rel="noopener noreferrer">
              {t("sendWa")}
            </a>
          ) : null}
          <button className="btn ghost" onClick={copySummary}>
            {t("copySummary")}
          </button>
          <Link className="btn ghost" href="/shop">
            {t("continueShopping")}
          </Link>
        </div>
      </div>
    </div>
  );
}
