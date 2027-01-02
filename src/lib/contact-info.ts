import { normalizeEgyptianMobile, whatsappDigits } from "./phone";

/**
 * Trial/placeholder contact detection (audit ح5, UI part).
 *
 * The bundled defaults carry a zeros WhatsApp number and an `.example`
 * email so the store can render before Supabase answers. Those values
 * must never reach a visitor: contact/order buttons and the trial
 * email/phone are hidden until real data arrives, and shown again as
 * soon as it does. Real live values (including the real social pages)
 * are untouched — only recognizably fake or malformed values hide.
 */

/** Local-form numbers that are placeholders, not a real shop line. */
function isTrialLocalMobile(local: string): boolean {
  if (local === "01000000000") return true;
  // 01 followed by nine identical digits (01000000000, 01111111111…)
  // is a typed placeholder, not a subscriber number.
  return /^01(\d)\1{8}$/.test(local);
}

/** True when the settings WhatsApp value is a real, dialable number. */
export function isRealWhatsApp(value: unknown): boolean {
  const local = normalizeEgyptianMobile(value);
  return Boolean(local) && !isTrialLocalMobile(local as string);
}

/** True when the settings phone is a real Egyptian mobile. */
export function isRealPhone(value: unknown): boolean {
  const local = normalizeEgyptianMobile(value);
  return Boolean(local) && !isTrialLocalMobile(local as string);
}

/** True when the settings email looks real (not `.example` & friends). */
export function isRealEmail(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const email = value.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return false;
  const domain = email.split("@")[1];
  if (/\.(example|test|invalid|localhost)$/.test(domain)) return false;
  if (domain === "example.com" || domain.endsWith(".example.com")) return false;
  return true;
}

/**
 * True when a social URL points at an actual account. The bundled
 * defaults are bare domains (`https://facebook.com/`) with no account
 * path; the live store's real page URLs have a path and stay visible.
 */
export function isRealSocialUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    return url.pathname.replace(/\//g, "").length > 0;
  } catch {
    return false;
  }
}

/** wa.me link for a message, or "" when no real WhatsApp is configured. */
export function buildWhatsAppLink(whatsapp: unknown, message: string): string {
  if (!isRealWhatsApp(whatsapp)) return "";
  return `https://wa.me/${whatsappDigits(whatsapp)}?text=${encodeURIComponent(message)}`;
}
