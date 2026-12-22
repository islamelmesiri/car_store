"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { assetPath, discount, routePath } from "@/lib/store-data";
import type { Banner, Brand, Faq, Product, Review } from "@/types/store";
import { useStore } from "./store-provider";

const asRecord = (value: unknown) => value as Record<string, unknown>;

export function StockLabel({ product }: { product: Product }) {
  const { t } = useStore();
  if (product.stock <= 0) return <span className="stock out">{t("outOfStock")}</span>;
  if (product.stock <= 5) return <span className="stock low">{t("lowStock", { n: product.stock })}</span>;
  return <span className="stock ok">{t("inStock")}</span>;
}

export function ProductCard({ product }: { product: Product }) {
  const { L, addToCart, categoryName, money, t } = useStore();
  const [failedSrc, setFailedSrc] = useState("");
  const originalSrc = assetPath(product.images[0]);
  const imageSrc = failedSrc === originalSrc ? "/assets/logo/icon-dark.svg" : originalSrc;
  const off = discount(product);
  const name = L(asRecord(product), "name");

  return (
    <article className="card">
      <Link className="imgwrap" href={`/products/${product.slug}`}>
        {off ? <span className="badge">-{off}%</span> : null}
        {product.stock <= 0 ? <span className="badge out badge-end">{t("soldOut")}</span> : null}
        {/* Plain img preserves admin-uploaded data URLs and the original crop exactly. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc || "/assets/logo/icon-dark.svg"}
          alt={name}
          loading="lazy"
          onError={() => setFailedSrc(originalSrc)}
        />
      </Link>
      <div className="body">
        <span className="cat">{categoryName(product.category)}</span>
        <h3>
          <Link href={`/products/${product.slug}`}>{name}</Link>
        </h3>
        <div className="price">
          {product.compareAt > product.price ? <s>{money(product.compareAt)}</s> : null}
          {money(product.price)}
        </div>
        <StockLabel product={product} />
        <button
          className="btn add"
          disabled={product.stock <= 0}
          onClick={() => addToCart(product.id, 1, product.options?.[0] || "")}
        >
          {product.stock <= 0 ? t("soldOut") : t("addToCart")}
        </button>
      </div>
    </article>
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

export function FitmentBar() {
  const { fitment } = useStore();
  return (
    <FitmentBarInner
      key={`${fitment.brand || ""}|${fitment.model || ""}|${fitment.year || ""}`}
    />
  );
}

function FitmentBarInner() {
  const { L, brandBySlug, brands, fitment, setFitment, t } = useStore();
  const router = useRouter();
  const [brand, setBrand] = useState(fitment.brand || "");
  const [model, setModel] = useState(fitment.model || "");
  const [year, setYear] = useState(fitment.year || "");
  const years = useMemo(() => Array.from({ length: 17 }, (_, index) => 2026 - index), []);
  const selectedBrand = brandBySlug(brand);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFitment({ brand, model, year });
    router.push(brand ? `/cars/${brand}` : "/shop");
  };

  return (
    <section className="wrap fitment-wrap">
      <form className="fitment panel" onSubmit={submit}>
        <h3 className="display">{t("fitTitle")}</h3>
        <div className="fit-grid">
          <div>
            <label>{t("fitBrand")}</label>
            <select
              value={brand}
              onChange={(event) => {
                setBrand(event.target.value);
                setModel("");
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
            <label>{t("fitModel")}</label>
            <select value={model} onChange={(event) => setModel(event.target.value)}>
              <option value="">{t("allModels")}</option>
              {(selectedBrand?.models || []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>{t("fitYear")}</label>
            <select value={year} onChange={(event) => setYear(event.target.value)}>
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
    </section>
  );
}

export function BrandCard({ brand }: { brand: Brand }) {
  const { L } = useStore();
  const [failed, setFailed] = useState(false);
  const name = L(asRecord(brand), "name");
  return (
    <Link className="brand-card" href={`/cars/${brand.slug}`} aria-label={name}>
      {brand.logo && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={assetPath(brand.logo)}
          alt={`${name} logo`}
          loading="lazy"
          style={brand.logo.includes("jsdelivr") ? { filter: "invert(1)" } : undefined}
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
  const { L, isAr, setLightbox } = useStore();
  const [failed, setFailed] = useState(false);
  const name = L(asRecord(review), "name");
  const image = assetPath(review.image);
  return (
    <article className="review-card">
      <button
        className="review-img"
        onClick={() => image && setLightbox({ src: image, alt: name })}
        aria-label={name}
      >
        {image && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={`${isAr ? "سكرين شوت رأي" : "Review screenshot"} ${name}`}
            loading="lazy"
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="review-fallback">
            💬
            <br />
            {name}
          </span>
        )}
      </button>
      <div className="review-meta">
        <b>{name}</b>
        <span className="muted">{L(asRecord(review), "product")}</span>
      </div>
    </article>
  );
}

export function BannerSection({ banner }: { banner: Banner }) {
  const { L, isAr, waLink } = useStore();
  const isWhatsApp = banner.link === "whatsapp";
  const href = isWhatsApp
    ? waLink(isAr ? "مرحباً AUTO ZONE" : "Hello AUTO ZONE")
    : routePath(banner.link);
  return (
    <section className="wrap banner-wrap reveal">
      <div className="promo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetPath(banner.image)} alt="" loading="lazy" />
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
  const fit = product.fitment;
  const yearOk =
    !fitment.year ||
    ((fit?.yearFrom || 2010) <= Number(fitment.year) && Number(fitment.year) <= (fit?.yearTo || 2026));
  const modelOk =
    !fitment.model || !(fit?.models || []).length || fit.models.includes(fitment.model);
  const brands = fit?.brands || ["all"];
  const ok = (brands.includes("all") || brands.includes(fitment.brand)) && yearOk && modelOk;
  return <p className={`fit-note ${ok ? "ok" : "warn"}`}>{ok ? t("fitOk", { car }) : t("fitNo", { car })}</p>;
}
