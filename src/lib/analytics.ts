"use client";

import { getSupabaseClient } from "./supabase";

export type AnalyticsEventType = "page_view" | "whatsapp_click";
export type AnalyticsPeriodKey = "today" | "last7" | "last30";

export interface AnalyticsPeriod {
  uniqueVisitors: number;
  visits: number;
  pageViews: number;
  whatsappClicks: number;
  orders: number;
}

export interface AnalyticsTopItem {
  path: string;
  label: string;
  views: number;
  uniqueVisitors: number;
}

export interface AnalyticsSummary {
  generatedAt: string;
  timezone: string;
  periods: Record<AnalyticsPeriodKey, AnalyticsPeriod>;
  topPages: Record<AnalyticsPeriodKey, AnalyticsTopItem[]>;
  topProducts: Record<AnalyticsPeriodKey, AnalyticsTopItem[]>;
}

const VISITOR_KEY = "az_analytics_visitor_id";
const SESSION_KEY = "az_analytics_session_id";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BOT_PATTERN =
  /bot|crawler|spider|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|preview/i;

let memoryVisitorId = "";
let memorySessionId = "";
let lastPageViewKey = "";
let lastPageViewAt = 0;

function createUuid(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to the manual UUID below.
  }

  const bytes = new Uint8Array(16);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function storedId(
  storageName: "localStorage" | "sessionStorage",
  key: string,
  memoryValue: string,
  remember: (value: string) => void,
): string {
  try {
    const storage = window[storageName];
    const existing = storage.getItem(key) || "";
    if (UUID_PATTERN.test(existing)) {
      remember(existing);
      return existing;
    }
    const created = createUuid();
    storage.setItem(key, created);
    remember(created);
    return created;
  } catch {
    if (UUID_PATTERN.test(memoryValue)) return memoryValue;
    const created = createUuid();
    remember(created);
    return created;
  }
}

function visitorId(): string {
  return storedId("localStorage", VISITOR_KEY, memoryVisitorId, (value) => {
    memoryVisitorId = value;
  });
}

function sessionId(): string {
  return storedId("sessionStorage", SESSION_KEY, memorySessionId, (value) => {
    memorySessionId = value;
  });
}

export function normalizeAnalyticsPath(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  let path = pathname.trim();
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  path = path.split(/[?#]/, 1)[0] || "/";
  if (path.length > 1) path = path.replace(/\/+$/, "") || "/";
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  if (path.length > 300 || /[\s\\]/.test(path)) return null;
  return path;
}

function shouldTrack(path: string): boolean {
  try {
    if (typeof window === "undefined" || typeof navigator === "undefined") return false;
    if (navigator.webdriver) return false;
    if (BOT_PATTERN.test(navigator.userAgent || "")) return false;
    if (new URLSearchParams(window.location.search).get("preview") === "1") return false;
    const hostname = window.location.hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
      return false;
    }
    return Boolean(normalizeAnalyticsPath(path));
  } catch {
    return false;
  }
}

function referrerHost(): string | null {
  try {
    if (!document.referrer) return null;
    const host = new URL(document.referrer).hostname.toLowerCase();
    if (!host || host === window.location.hostname.toLowerCase() || host.length > 253) {
      return null;
    }
    return /^[a-z0-9.-]+$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/**
 * Fire-and-forget analytics. It intentionally swallows every failure so a
 * missing table/SQL setup, offline browser, or blocked storage can never
 * interrupt shopping, checkout, or WhatsApp.
 */
export function trackAnalyticsEvent(
  eventType: AnalyticsEventType,
  pathname?: string | null,
): void {
  try {
    const path = normalizeAnalyticsPath(pathname || window.location.pathname);
    if (!path || !shouldTrack(path)) return;

    const visitor = visitorId();
    const session = sessionId();

    if (eventType === "page_view") {
      const key = `${session}|${path}`;
      const now = Date.now();
      // React StrictMode can run effects twice in development. A short
      // same-session/same-path window prevents that double count while a
      // later genuine return to the page still counts.
      if (key === lastPageViewKey && now - lastPageViewAt < 2000) return;
      lastPageViewKey = key;
      lastPageViewAt = now;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    void supabase
      .from("analytics_events")
      .insert({
        event_type: eventType,
        visitor_id: visitor,
        session_id: session,
        path,
        referrer_host: eventType === "page_view" ? referrerHost() : null,
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    // Analytics must never surface an error to a customer.
  }
}

export function trackWhatsAppClick(pathname?: string | null): void {
  trackAnalyticsEvent("whatsapp_click", pathname);
}

function asNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function normalizePeriod(value: unknown): AnalyticsPeriod {
  const row = (value || {}) as Record<string, unknown>;
  return {
    uniqueVisitors: asNumber(row.unique_visitors),
    visits: asNumber(row.visits),
    pageViews: asNumber(row.page_views),
    whatsappClicks: asNumber(row.whatsapp_clicks),
    orders: asNumber(row.orders),
  };
}

function normalizeTopItems(value: unknown): AnalyticsTopItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const row = (item || {}) as Record<string, unknown>;
      return {
        path: typeof row.path === "string" ? row.path : "",
        label: typeof row.label === "string" ? row.label : "",
        views: asNumber(row.views),
        uniqueVisitors: asNumber(row.unique_visitors),
      };
    })
    .filter((item) => item.path);
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase is not configured");

  const { data, error } = await supabase.rpc("admin_analytics_summary");
  if (error) throw error;

  const root = (data || {}) as Record<string, unknown>;
  const periods = (root.periods || {}) as Record<string, unknown>;
  const topPages = (root.top_pages || {}) as Record<string, unknown>;
  const topProducts = (root.top_products || {}) as Record<string, unknown>;

  return {
    generatedAt: typeof root.generated_at === "string" ? root.generated_at : "",
    timezone: typeof root.timezone === "string" ? root.timezone : "Africa/Cairo",
    periods: {
      today: normalizePeriod(periods.today),
      last7: normalizePeriod(periods.last7),
      last30: normalizePeriod(periods.last30),
    },
    topPages: {
      today: normalizeTopItems(topPages.today),
      last7: normalizeTopItems(topPages.last7),
      last30: normalizeTopItems(topPages.last30),
    },
    topProducts: {
      today: normalizeTopItems(topProducts.today),
      last7: normalizeTopItems(topProducts.last7),
      last30: normalizeTopItems(topProducts.last30),
    },
  };
}

export function isAnalyticsSetupError(error: unknown): boolean {
  const row = (error || {}) as { code?: unknown; message?: unknown; details?: unknown };
  const text = `${String(row.code || "")} ${String(row.message || "")} ${String(row.details || "")}`.toLowerCase();
  return (
    text.includes("admin_analytics_summary") ||
    text.includes("analytics_events") ||
    text.includes("pgrst202") ||
    text.includes("42p01") ||
    text.includes("42883") ||
    text.includes("could not find the function") ||
    text.includes("does not exist")
  );
}
