"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackAnalyticsEvent, trackWhatsAppClick } from "@/lib/analytics";

function isWhatsAppHref(href: string): boolean {
  try {
    const url = new URL(href, window.location.href);
    const host = url.hostname.toLowerCase();
    return host === "wa.me" || host === "api.whatsapp.com" || host === "web.whatsapp.com";
  } catch {
    return false;
  }
}

/**
 * Storefront-only analytics: page views on route changes plus clicks on any
 * WhatsApp anchor. /admin is excluded inside the tracking helper. Buttons
 * that open WhatsApp with window.open call trackWhatsAppClick directly.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname) trackAnalyticsEvent("page_view", pathname);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      try {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const anchor = target.closest("a[href]");
        if (!(anchor instanceof HTMLAnchorElement)) return;
        if (isWhatsAppHref(anchor.href)) {
          trackWhatsAppClick(window.location.pathname);
        }
      } catch {
        // Never interfere with the customer's click.
      }
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
