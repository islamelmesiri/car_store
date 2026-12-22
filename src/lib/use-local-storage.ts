"use client";

import { useMemo, useSyncExternalStore } from "react";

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
    () => window.localStorage.getItem(key),
    () => null,
  );
}

export function useLocalStorageJSON<T>(key: string, fallback: T): T {
  const raw = useLocalStorageRaw(key);
  return useMemo(() => {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
    // fallback is expected to be a stable literal at call sites
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);
}
