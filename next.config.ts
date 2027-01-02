import type { NextConfig } from "next";

/**
 * Security headers (audit م14).
 *
 * Everything except CSP is enforced immediately: the store (and the
 * admin login) must never be framed, MIME sniffing is off, referrers
 * are trimmed, and device APIs the store does not use are disabled.
 *
 * CSP starts as Report-Only on purpose: the app ships inline scripts
 * (language bootstrap, JSON-LD), inline styles, admin-uploaded data-URL
 * images, and product/brand images from Supabase storage and CDNs.
 * Enforcing a guessed policy right before launch could silently break
 * checkout or images; Report-Only surfaces violations in the browser
 * console with zero breakage. After a clean observation period on the
 * live site, rename the header to Content-Security-Policy to enforce.
 * The directives already allow Supabase (https + realtime wss), fonts
 * (self-hosted by next/font), images (https/data/blob), and wa.me form
 * targets, so the eventual enforcing policy needs no loosening.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "media-src 'self' data: blob: https:",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://wa.me",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cdn.simpleicons.org" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
