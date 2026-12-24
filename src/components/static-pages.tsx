"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { trackWhatsAppClick } from "@/lib/analytics";
import { visible } from "@/lib/store-data";
import { NotFoundContent } from "./home-shop";
import { useDocumentTitle, useStore } from "./store-provider";
import { FaqItem } from "./ui";

const asRecord = (value: unknown) => value as Record<string, unknown>;

export function AboutPage() {
  const { L, isAr, store, t } = useStore();
  const settings = store.settings;
  useDocumentTitle(`${t("about")} — ${settings.storeName}`);
  return (
    <div className="wrap">
      <div className="page-head">
        <span className="eyebrow">{t("about")}</span>
        <h1>{t("aboutTitle")}</h1>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="about-cover" src="/assets/logo/cover-about.jpg" alt="AUTO ZONE" loading="lazy" />
      <div className="prose">
        <p>
          {isAr
            ? "AUTO ZONE متجر إكسسوارات سيارات متخصص: بنختار كل منتج على أساس إنه يناسب عربيتك فعلاً — مقاس مظبوط، خامة تعيش، وشكل يليق بصالون عربيتك."
            : "AUTO ZONE is a specialist car accessories store: every product is chosen to truly fit your car — precise sizing, durable materials, and a premium look."}
        </p>
        <h2>{isAr ? "ليه إحنا؟" : "Why us?"}</h2>
        <ul>
          {store.trust.map((item, index) => (
            <li key={index}>
              <b>{L(asRecord(item), "title")}:</b> {L(asRecord(item), "desc")}
            </li>
          ))}
        </ul>
        <h2>{isAr ? "معلومات مهمة" : "Good to know"}</h2>
        <ul>
          {L(asRecord(settings), "shippingDays") ? (
            <li>
              {t("shipping")}: {L(asRecord(settings), "shippingDays")} —{" "}
              {isAr ? "لكل محافظات مصر" : "to all Egyptian governorates"}.
            </li>
          ) : null}
          <li>
            {t("returns")}: {isAr ? "خلال 14 يوم من الاستلام" : "within 14 days of delivery"}.
          </li>
          {L(asRecord(settings), "hours") ? (
            <li>
              {t("workingHours")}: {L(asRecord(settings), "hours")}.
            </li>
          ) : null}
          {[settings.phone, settings.email, L(asRecord(settings), "address")].filter(Boolean).length ? (
            <li>
              {t("contact")}:{" "}
              {[settings.phone, settings.email, L(asRecord(settings), "address")]
                .filter(Boolean)
                .join(" · ")}
              .
            </li>
          ) : null}
        </ul>
        <p className="cta-mt">
          <Link className="btn" href="/shop">
            {t("shopAll")}
          </Link>
        </p>
      </div>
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
