const FALLBACK_SITE_URL = "https://autozone-store.vercel.app";

function normalizeSiteUrl(value: string | undefined): string {
  if (!value?.trim()) return FALLBACK_SITE_URL;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return FALLBACK_SITE_URL;
    return url.origin;
  } catch {
    return FALLBACK_SITE_URL;
  }
}

/**
 * Public origin used for canonical/social/structured-data URLs.
 * NEXT_PUBLIC_SITE_URL can override it when a custom domain is connected.
 */
export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path.startsWith("/") ? path : `/${path}`, `${SITE_URL}/`).toString();
}
