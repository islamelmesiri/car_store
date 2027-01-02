"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { trackWhatsAppClick } from "@/lib/analytics";
import { visible } from "@/lib/store-data";
import { NotFoundContent } from "./home-shop";
import { useDocumentTitle, useStore } from "./store-provider";
import { FaqItem } from "./ui";

const asRecord = (value: unknown) => value as Record<string, unknown>;

const ABOUT_WHY_PANELS = [
  { key: "quality", titleKey: "trustQuality", image: "/assets/trust/quality.webp", match: /quality|warranty|جودة|ضمان/i },
  { key: "delivery", titleKey: "trustDelivery", image: "/assets/trust/delivery.webp", match: /delivery|cash|توصيل|استلام/i },
  { key: "returns", titleKey: "trustReturns", image: "/assets/trust/returns.webp", match: /return|استرجاع|استبدال/i },
  { key: "support", titleKey: "trustSupport", image: "/assets/trust/support.webp", match: /support|دعم|خدمة/i },
] as const;

export function AboutPage() {
  const { L, isAr, store, t } = useStore();
  const settings = store.settings;
  const [activeWhy, setActiveWhy] = useState(0);
  useDocumentTitle(`${t("about")} — ${settings.storeName}`);

  const panels = ABOUT_WHY_PANELS.map((panel) => ({
    ...panel,
    benefits: store.trust.filter((item) =>
      panel.match.test(`${String(asRecord(item).titleEn ?? "")} ${String(asRecord(item).titleAr ?? "")}`),
    ),
  })).filter((panel) => panel.benefits.length);
  const current = panels[Math.min(activeWhy, Math.max(0, panels.length - 1))];

  const info = [
    L(asRecord(settings), "shippingDays")
      ? {
          label: t("shipping"),
          value: `${L(asRecord(settings), "shippingDays")} — ${isAr ? "لكل محافظات مصر" : "to all Egyptian governorates"}`,
        }
      : null,
    {
      label: t("returns"),
      value: isAr ? "خلال 14 يوم من الاستلام" : "within 14 days of delivery",
    },
    L(asRecord(settings), "hours")
      ? { label: t("workingHours"), value: L(asRecord(settings), "hours") }
      : null,
    [settings.phone, settings.email, L(asRecord(settings), "address")].filter(Boolean).length
      ? {
          label: t("contact"),
          value: [settings.phone, settings.email, L(asRecord(settings), "address")]
            .filter(Boolean)
            .join(" · "),
        }
      : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div className="wrap about-page">
      <section className="about-hero">
        <div className="about-hero-copy">
          <span className="eyebrow">{t("about")}</span>
          <h1>{t("aboutTitle")}</h1>
          <p>
            {isAr
              ? "مقاس مظبوط، خامة تعيش، وشكل يليق بصالون عربيتك."
              : "Precise sizing, durable materials, and a premium look."}
          </p>
          <Link className="btn about-hero-cta" href="/shop">
            {t("shopAll")}
          </Link>
        </div>
        <picture className="about-hero-car">
          <source media="(max-width: 640px)" srcSet="/assets/about/hero-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/about/hero.webp" alt="" />
        </picture>
      </section>

      <p className="about-intro">
        {isAr
          ? "AUTO ZONE متجر إكسسوارات سيارات متخصص: بنختار كل منتج على أساس إنه يناسب عربيتك فعلاً — مقاس مظبوط، خامة تعيش، وشكل يليق بصالون عربيتك."
          : "AUTO ZONE is a specialist car accessories store: every product is chosen to truly fit your car — precise sizing, durable materials, and a premium look."}
      </p>

      <section className="about-why" aria-labelledby="about-why-title">
        <div className="about-section-head">
          <span className="eyebrow">{t("whyAutoZone")}</span>
          <h2 id="about-why-title">{isAr ? "ليه إحنا؟" : "Why us?"}</h2>
        </div>

        <div className="trust-tabs about-trust-tabs">
          <div className="trust-tablist" role="tablist" aria-label={t("whyAutoZone")}>
            {panels.map((panel, index) => (
              <button
                key={panel.key}
                type="button"
                role="tab"
                aria-selected={index === activeWhy}
                className={`trust-tab ${index === activeWhy ? "on" : ""}`}
                onClick={() => setActiveWhy(index)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                    event.preventDefault();
                    setActiveWhy((activeWhy + 1) % panels.length);
                  }
                  if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                    event.preventDefault();
                    setActiveWhy((activeWhy - 1 + panels.length) % panels.length);
                  }
                }}
              >
                <span className="trust-num">{String(index + 1).padStart(2, "0")}</span>
                <span>{t(panel.titleKey)}</span>
              </button>
            ))}
          </div>

          {current ? (
            <div className="trust-panel about-trust-panel" role="tabpanel" key={current.key}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.image} alt="" loading="lazy" />
              <div className="trust-panel-copy">
                <span className="trust-panel-num">{String(activeWhy + 1).padStart(2, "0")}</span>
                <h3>{t(current.titleKey)}</h3>
                {current.benefits.map((item) => (
                  <p key={`${String(asRecord(item).titleEn)}-${String(asRecord(item).descEn)}`}>
                    <strong>{L(asRecord(item), "title")}:</strong> {L(asRecord(item), "desc")}
                  </p>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="about-good" aria-labelledby="about-good-title">
        <picture>
          <source media="(max-width: 640px)" srcSet="/assets/about/good-to-know-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/about/good-to-know.webp" alt="" loading="lazy" />
        </picture>
        <div className="about-good-copy">
          <span className="eyebrow">AUTO ZONE</span>
          <h2 id="about-good-title">{isAr ? "معلومات مهمة" : "Good to know"}</h2>
          <div className="about-info-chips">
            {info.map((item) => (
              <div className="about-info-chip" key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
          <Link className="btn" href="/shop">
            {t("shopAll")}
          </Link>
        </div>
      </section>
    </div>
  );
}

export function ContactPage() {
  const { L, isAr, store, t, toast, waLink } = useStore();
  const settings = store.settings;
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  useDocumentTitle(`${t("contactTitle")} — ${settings.storeName}`);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const okName = name.trim().length >= 2;
    const okContact =
      /^01[0125]\d{8}$/.test(contact.trim()) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim());
    const okMessage = message.trim().length >= 5;
    setErrors({ name: !okName, contact: !okContact, message: !okMessage });
    if (!(okName && okContact && okMessage)) return;
    const text = `${isAr ? "رسالة من موقع" : "Message from"} ${settings.storeName}:\n${t("fullName")}: ${name.trim()}\n${t("phoneOrEmail")}: ${contact.trim()}\n${t("yourMsg")}: ${message.trim()}`;
    trackWhatsAppClick(window.location.pathname);
    window.open(waLink(text), "_blank", "noopener,noreferrer");
    toast(t("waOpened"));
    setName("");
    setContact("");
    setMessage("");
  };

  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("contact")}</span>
        <h1>{t("contactTitle")}</h1>
      </div>
      <div className="two-col">
        <form className="panel" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="ct-name">{t("fullName")} *</label>
            <input id="ct-name" value={name} onChange={(event) => setName(event.target.value)} />
            <div className="err" style={{ display: errors.name ? "block" : "none" }}>
              {t("errName")}
            </div>
          </div>
          <div className="field">
            <label htmlFor="ct-contact">{t("phoneOrEmail")} *</label>
            <input
              id="ct-contact"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
            />
            <div className="err" style={{ display: errors.contact ? "block" : "none" }}>
              {t("errContact")}
            </div>
          </div>
          <div className="field">
            <label htmlFor="ct-msg">{t("yourMsg")} *</label>
            <textarea
              id="ct-msg"
              rows={4}
              placeholder={isAr ? "نوع عربيتك وسؤالك…" : "Your car and your question…"}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
            <div className="err" style={{ display: errors.message ? "block" : "none" }}>
              {t("errMsg")}
            </div>
          </div>
          <button className="btn block" type="submit">
            {t("sendMsg")}
          </button>
        </form>
        <aside className="panel">
          <h3 className="display panel-title">{t("fastest")}</h3>
          <p className="muted">
            {isAr
              ? "كلمنا واتساب وهنرد في أوقات العمل."
              : "Message us on WhatsApp during working hours."}
          </p>
          <p className="cta-mt">
            <a
              className="btn"
              href={waLink(isAr ? "مرحباً AUTO ZONE" : "Hello AUTO ZONE")}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("chatWa")}
            </a>
          </p>
          {(() => {
            const lines = [
              settings.phone,
              settings.email,
              L(asRecord(settings), "address"),
              L(asRecord(settings), "hours")
                ? `${t("workingHours")}: ${L(asRecord(settings), "hours")}`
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
        </aside>
      </div>
    </div>
  );
}

export function FaqPage() {
  const { isAr, store, t } = useStore();
  useDocumentTitle(`${t("faq")} — ${store.settings.storeName}`);
  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("faq")}</span>
        <h1>{isAr ? "الأسئلة الشائعة" : "Frequently Asked Questions"}</h1>
      </div>
      <div className="prose faq-prose">
        {visible(store.faqs).map((faq) => (
          <FaqItem key={faq.id} faq={faq} />
        ))}
        <p className="cta-mt">
          {isAr ? "لسه عندك سؤال؟" : "Still have a question?"}{" "}
          <Link href="/contact" className="red-link">
            {t("contactTitle")}
          </Link>
        </p>
      </div>
    </div>
  );
}

export function PolicyPage({ policyKey }: { policyKey: string }) {
  const { L, store, t } = useStore();
  const policy = store.policies[policyKey];
  useDocumentTitle(
    policy ? `${L(asRecord(policy), "title")} — ${store.settings.storeName}` : t("notFound"),
  );
  if (!policy) return <NotFoundContent />;

  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("policies")}</span>
        <h1>{L(asRecord(policy), "title")}</h1>
      </div>
      <div className="policy-nav">
        {Object.keys(store.policies).map((key) => (
          <Link
            key={key}
            className={`policy-chip ${key === policyKey ? "on" : ""}`}
            href={`/policies/${key}`}
          >
            {L(asRecord(store.policies[key]), "title")}
          </Link>
        ))}
      </div>
      <div className="prose">
        <p>{L(asRecord(policy), "body")}</p>
        {(() => {
          const parts = [
            store.settings.phone,
            store.settings.email,
            L(asRecord(store.settings), "hours")
              ? `${t("workingHours")}: ${L(asRecord(store.settings), "hours")}`
              : "",
          ].filter(Boolean);
          return parts.length ? (
            <p className="cta-mt">
              {t("contact")}: {parts.join(" · ")}
            </p>
          ) : null;
        })()}
      </div>
    </div>
  );
}
