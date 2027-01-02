"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { trackWhatsAppClick } from "@/lib/analytics";
import { normalizeEgyptianMobile } from "@/lib/phone";
import { visible } from "@/lib/store-data";
import { NotFoundContent } from "./home-shop";
import { useDocumentTitle, useStore } from "./store-provider";
import { FaqItem, noWidow } from "./ui";

const asRecord = (value: unknown) => value as Record<string, unknown>;

// Why us shows the original About benefits from store.trust exactly as
// they are (six items, original titles and text) — not the grouped
// four Built on Trust panels from the home page. Each benefit gets an
// image that expresses its own wording.
const ABOUT_WHY_IMAGES: { match: RegExp; image: string }[] = [
  { match: /cash|الدفع عند الاستلام/i, image: "/assets/about/cash-on-delivery.webp" },
  { match: /warranty|ضمان/i, image: "/assets/about/warranty.webp" },
  { match: /delivery|توصيل/i, image: "/assets/trust/delivery.webp" },
  { match: /return|استرجاع|استبدال/i, image: "/assets/trust/returns.webp" },
  { match: /support|دعم|خدمة/i, image: "/assets/trust/support.webp" },
  { match: /quality|جودة/i, image: "/assets/trust/quality.webp" },
];

export function HowItWorksSection() {
  const { isAr, t } = useStore();
// How it works replaces the old Good to know block, whose shipping /
// returns wording duplicated Why us. These steps only describe how
// the store already works; no new promises.
const steps = isAr
  ? [
      {
        title: "اختار عربيتك",
        text: "حدد البراند والموديل والسنة، وهنرشح لك اللي يناسبها.",
      },
      {
        title: "شوف المتوافق وأكّده",
        text: "اتصفح المنتجات المتوافقة مع عربيتك، ولو محتاج تأكيد مقاس أو توافق كلمنا واتساب.",
      },
      {
        title: "اطلب وادفع عند الاستلام",
        text: "أكّد طلبك وادفع كاش لما يوصلك.",
      },
    ]
  : [
      {
        title: "Pick your car",
        text: "Choose the brand, model and year, and we surface what fits it.",
      },
      {
        title: "See what fits, confirm it",
        text: "Browse products compatible with your car, and message us on WhatsApp if you need sizing or fitment confirmed.",
      },
      {
        title: "Order, pay on delivery",
        text: "Confirm your order and pay cash when it arrives.",
      },
    ];

  return (
    <section className="about-good" aria-labelledby="how-it-works-title">
      <picture>
        <source media="(max-width: 640px)" srcSet="/assets/about/good-to-know-mobile.webp" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/about/good-to-know.webp" alt="" loading="lazy" />
      </picture>
      <div className="about-good-copy">
        <span className="eyebrow">AUTO ZONE</span>
        <h2 id="how-it-works-title">{isAr ? "إزاي بنشتغل؟" : "How it works"}</h2>
        <div className="about-info-chips about-steps">
          {steps.map((step, index) => (
            <div className="about-info-chip" key={step.title}>
              <span>
                {String(index + 1).padStart(2, "0")} · {step.title}
              </span>
              <strong>{step.text}</strong>
            </div>
          ))}
        </div>
        <Link className="btn" href="/shop">
          {t("shopAll")}
        </Link>
      </div>
    </section>
  );
}

export function AboutPage() {
  const { L, isAr, store, t } = useStore();
  const settings = store.settings;
  const [activeWhy, setActiveWhy] = useState(0);
  useDocumentTitle(`${t("about")} — ${settings.storeName}`);

  const panels = store.trust.map((item) => {
    const record = asRecord(item);
    const title = `${String(record.titleEn ?? "")} ${String(record.titleAr ?? "")}`;
    return {
      item,
      image:
        ABOUT_WHY_IMAGES.find((entry) => entry.match.test(title))?.image ??
        "/assets/trust/quality.webp",
    };
  });
  const current = panels[Math.min(activeWhy, Math.max(0, panels.length - 1))];

  return (
    <div className="wrap about-page">
      <section className="about-hero">
        <picture className="about-hero-bg">
          <source media="(max-width: 640px)" srcSet="/assets/about/hero-wide-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/about/hero-wide.webp" alt="" fetchPriority="high" />
        </picture>
        <div className="about-hero-copy">
          <span className="eyebrow">{t("about")}</span>
          <h1>
            {isAr ? (
              <>
                مصمم لتجربة
                <br />
                قيادة أفضل
              </>
            ) : (
              <>
                Engineered for
                <br />
                the Drive
              </>
            )}
          </h1>
          <p>
            {isAr
              ? "بنختار كل منتج على أساس إنه يناسب عربيتك فعلاً — مقاس مظبوط، خامة تعيش، وشكل يليق بصالون عربيتك."
              : "Every product is chosen to truly fit your car — precise sizing, durable materials, and a premium look."}
          </p>
        </div>
      </section>

      <section className="about-why" aria-labelledby="about-why-title">
        <div className="about-section-head">
          <span className="eyebrow">{t("whyAutoZone")}</span>
          <h2 id="about-why-title">{isAr ? "ليه إحنا؟" : "Why us?"}</h2>
        </div>

        <div className="trust-tabs about-trust-tabs">
          <div className="trust-tablist" role="tablist" aria-label={t("whyAutoZone")}>
            {panels.map((panel, index) => (
              <button
                key={`${String(asRecord(panel.item).titleEn)}-${index}`}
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
                <span>{noWidow(L(asRecord(panel.item), "title"))}</span>
              </button>
            ))}
          </div>

          {current ? (
            <div
              className="trust-panel about-trust-panel"
              role="tabpanel"
              key={String(asRecord(current.item).titleEn)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.image} alt="" loading="lazy" />
              <div className="trust-panel-copy">
                <span className="trust-panel-num">{String(activeWhy + 1).padStart(2, "0")}</span>
                <h3>{noWidow(L(asRecord(current.item), "title"))}</h3>
                <p>{noWidow(L(asRecord(current.item), "desc"))}</p>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <HowItWorksSection />
    </div>
  );
}

export function ContactPage() {
  const { L, emailReady, isAr, phoneReady, store, t, toast, waLink, whatsappReady } = useStore();
  const settings = store.settings;
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  useDocumentTitle(`${t("contactTitle")} — ${settings.storeName}`);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const okName = name.trim().length >= 2;
    // Phone-or-email with Egyptian normalization (م8): +20/0020, spaces,
    // dashes and Arabic digits are accepted and stored as 01xxxxxxxxx.
    const normalizedPhone = normalizeEgyptianMobile(contact);
    const okContact =
      Boolean(normalizedPhone) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim());
    const okMessage = message.trim().length >= 5;
    setErrors({ name: !okName, contact: !okContact, message: !okMessage });
    if (!(okName && okContact && okMessage)) return;
    if (!whatsappReady) {
      toast(t("contactWaSoon"));
      return;
    }
    const contactValue = normalizedPhone || contact.trim();
    const text = `${isAr ? "رسالة من موقع" : "Message from"} ${settings.storeName}:\n${t("fullName")}: ${name.trim()}\n${t("phoneOrEmail")}: ${contactValue}\n${t("yourMsg")}: ${message.trim()}`;
    trackWhatsAppClick(window.location.pathname);
    const opened = window.open(waLink(text), "_blank", "noopener,noreferrer");
    // Only clear the form after WhatsApp actually opened (م10); a
    // blocked popup keeps the customer's message intact for a retry.
    if (!opened) {
      toast(t("contactSendFailed"));
      return;
    }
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
          {whatsappReady ? (
            <button className="btn block" type="submit">
              {t("sendMsg")}
            </button>
          ) : (
            <p className="muted">{t("contactWaSoon")}</p>
          )}
        </form>
        <aside className="panel">
          <h3 className="display panel-title">{t("fastest")}</h3>
          <p className="muted">
            {isAr
              ? "كلمنا واتساب وهنرد في أوقات العمل."
              : "Message us on WhatsApp during working hours."}
          </p>
          {whatsappReady ? (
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
          ) : (
            <p className="muted">{t("contactWaSoon")}</p>
          )}
          {(() => {
            const lines = [
              phoneReady ? settings.phone : "",
              emailReady ? settings.email : "",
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
  const { L, emailReady, phoneReady, store, t } = useStore();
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
            phoneReady ? store.settings.phone : "",
            emailReady ? store.settings.email : "",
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
      {["shipping", "returns", "privacy", "terms", "warranty"].includes(policyKey) ? (
        <div className="policy-how">
          <HowItWorksSection />
        </div>
      ) : null}
    </div>
  );
}
