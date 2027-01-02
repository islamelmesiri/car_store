"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { CartItem, Fitment, LocalOrder } from "@/types/store";

const emptySubscribe = () => () => undefined;

/** True after hydration; false during server rendering and the first client render. */
export function useHydrated(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

function subscribeToStorage(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

/** Read a localStorage value without causing a hydration mismatch. */
export function useLocalStorageRaw(key: string): string | null {
  return useSyncExternalStore(
    subscribeToStorage,
    () => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
}

/**
 * Read + JSON-parse a localStorage value. When a `validate` shape check
 * is given, malformed data (older versions, hand-edited storage,
 * truncated writes) falls back instead of crashing the page (audit م16).
 */
export function useLocalStorageJSON<T>(
  key: string,
  fallback: T,
  validate?: (value: unknown) => T,
): T {
  const raw = useLocalStorageRaw(key);
  return useMemo(() => {
    if (!raw) return fallback;
    try {
      const parsed: unknown = JSON.parse(raw);
      return validate ? validate(parsed) : (parsed as T);
    } catch {
      return fallback;
    }
    // fallback/validate are expected to be stable at call sites
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);
}

/**
 * Write to localStorage without ever throwing: a full quota or blocked
 * storage must not break add-to-cart, checkout, or admin publish.
 * Returns whether the write landed.
 */
export function safeSetLocalStorage(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeRemoveLocalStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage unavailable — nothing to clean up.
  }
}

/** Parse a stored JSON value with a shape validator; fallback on any problem. */
export function readLocalJSON<T>(key: string, fallback: T, validate: (value: unknown) => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return validate(JSON.parse(raw) as unknown);
  } catch {
    return fallback;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const asString = (value: unknown): string => (typeof value === "string" ? value : "");

export const MAX_CART_LINES = 50;
export const MAX_FAVORITES = 200;
export const MAX_SAVED_ORDERS = 10;
export const MAX_RECENT = 8;

/** Shape-check a stored cart; drops malformed lines, clamps quantities. */
export function validateCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const lines: CartItem[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = asString(item.id).trim();
    if (!id) continue;
    const option = asString(item.option);
    const key = asString(item.key) || `${id}|${option}`;
    if (seen.has(key)) continue;
    const qtyRaw = Number(item.qty);
    if (!Number.isFinite(qtyRaw) || qtyRaw < 1) continue;
    seen.add(key);
    lines.push({ key, id, option, qty: Math.min(Math.floor(qtyRaw), 999) });
    if (lines.length >= MAX_CART_LINES) break;
  }
  return lines;
}

/** Shape-check stored favorite ids (strings only, deduped, capped). */
export function validateFavorites(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && Boolean(id.trim())))].slice(
    0,
    MAX_FAVORITES,
  );
}

/** Shape-check the saved car fitment. */
export function validateFitment(value: unknown): Fitment {
  if (!isRecord(value)) return {};
  const fitment: Fitment = {};
  if (typeof value.brand === "string" && value.brand.trim()) fitment.brand = value.brand;
  if (typeof value.model === "string" && value.model.trim()) fitment.model = value.model;
  if (typeof value.year === "string" && /^\d{4}$/.test(value.year.trim())) {
    fitment.year = value.year.trim();
  } else if (typeof value.year === "number" && value.year >= 1990 && value.year <= 2100) {
    fitment.year = String(value.year);
  }
  return fitment;
}

/** Shape-check recently-viewed product ids. */
export function validateRecent(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && Boolean(id.trim())))].slice(
    0,
    MAX_RECENT,
  );
}

function validateOrder(value: unknown): LocalOrder | null {
  if (!isRecord(value)) return null;
  const orderNo = asString(value.orderNo).trim();
  const summary = asString(value.summary);
  if (!orderNo || !summary) return null;
  return {
    orderNo,
    name: asString(value.name),
    phone: asString(value.phone),
    gov: asString(value.gov),
    address: asString(value.address),
    car: asString(value.car),
    notes: asString(value.notes),
    total: asString(value.total),
    summary,
    waLink: asString(value.waLink),
    items: Array.isArray(value.items)
      ? value.items.filter((item): item is string => typeof item === "string").slice(0, 100)
      : [],
    at: asString(value.at),
    waOpened: typeof value.waOpened === "boolean" ? value.waOpened : undefined,
    registered: typeof value.registered === "boolean" ? value.registered : undefined,
  };
}

/** Shape-check the saved-orders list and prune it to the newest entries. */
export function validateOrders(value: unknown): LocalOrder[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(validateOrder)
    .filter((order): order is LocalOrder => order !== null)
    .slice(-MAX_SAVED_ORDERS);
}

/** Shape-check the last-order record used by the success page. */
export function validateLastOrder(value: unknown): LocalOrder | null {
  return validateOrder(value);
}
