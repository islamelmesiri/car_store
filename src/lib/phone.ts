/**
 * Egyptian mobile normalization (audit م8).
 *
 * Customers type their number the way they say it: spaces, dashes,
 * Arabic-Indic digits (٠١٢٣), or with the country code (+20 / 0020).
 * Everything is normalized to the local form `01xxxxxxxxx` before
 * validation and storage, so the checkout, the contact form and the
 * WhatsApp order message all carry one consistent format.
 */

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩"; // U+0660–U+0669
const EASTERN_ARABIC = "۰۱۲۳۴۵۶۷۸۹"; // U+06F0–U+06F9

/** Convert Arabic-Indic / Eastern Arabic digits to Latin digits. */
export function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => {
    const arabic = ARABIC_INDIC.indexOf(digit);
    if (arabic >= 0) return String(arabic);
    return String(EASTERN_ARABIC.indexOf(digit));
  });
}

const EGYPTIAN_MOBILE = /^01[0125]\d{8}$/;

/**
 * Normalize a user-typed Egyptian mobile to `01xxxxxxxxx`.
 * Returns null when the input is not a valid Egyptian mobile.
 *
 * Accepted: `01012345678`, `010 1234 5678`, `010-1234-5678`,
 * `(010) 1234.5678`, `+20 101 234 5678`, `00201012345678`,
 * `201012345678`, and any of those with Arabic-Indic digits.
 */
export function normalizeEgyptianMobile(input: unknown): string | null {
  if (typeof input !== "string" && typeof input !== "number") return null;
  let digits = toLatinDigits(String(input)).trim();
  // Keep a leading + long enough to recognize the country code, then
  // drop every separator people commonly type.
  const hasPlus = digits.startsWith("+");
  digits = digits.replace(/[^\d]/g, "");
  if (!digits) return null;

  if (hasPlus) {
    if (!digits.startsWith("20")) return null;
    digits = digits.slice(2);
  } else if (digits.startsWith("0020")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("20") && digits.length === 12) {
    digits = digits.slice(2);
  }
  // After removing the country code the number may be 1xxxxxxxxx
  // (10 digits, no trunk zero) — restore the local 0.
  if (/^1[0125]\d{8}$/.test(digits)) digits = `0${digits}`;

  return EGYPTIAN_MOBILE.test(digits) ? digits : null;
}

export function isEgyptianMobile(input: unknown): boolean {
  return normalizeEgyptianMobile(input) !== null;
}

/**
 * Digits-only international form for wa.me links (`2010xxxxxxxx`),
 * or "" when the value is not a usable Egyptian mobile.
 */
export function whatsappDigits(input: unknown): string {
  const local = normalizeEgyptianMobile(input);
  return local ? `20${local.slice(1)}` : "";
}
