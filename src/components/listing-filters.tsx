"use client";

/**
 * Shared listing infrastructure for Shop / Collections / Offers / Brand
 * (audit م2 + م3): one filter panel (desktop sidebar + mobile
 * bottom-sheet), one active-filter chips row, and two-way URL query
 * sync so refresh, back/forward and shared marketing links all restore
 * the exact same filtered list.
 *
 * URL params: brand, model, year, cat, sub (comma-separated for
 * multi-select), q, sort, plus stock=1 and max=<EGP> for the two
 * sidebar filters that have no shorter name. Defaults are omitted, so
 * a plain /shop stays plain. Writes use router.replace (search and the
 * price slider debounced) to avoid flooding history while typing.
 * The saved car in localStorage is only a fallback seed: an explicit
 * URL car always wins, and the seed is written into the URL once so
 * the address bar always describes what is on screen.
 */

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Fitment, Product } from "@/types/store";
import { useStore } from "./store-provider";

const asRecord = (value: unknown) => value as Record<string, unknown>;

export type SortValue = "featured" | "price-asc" | "price-desc" | "name" | "discount";
const SORT_VALUES: SortValue[] = ["featured", "price-asc", "price-desc", "name", "discount"];

export interface ListingParams {
  brand: string;
  model: string;
  year: string;
  cats: string[];
  subs: string[];
  q: string;
  sort: SortValue;
  stock: boolean;
  max: number;
}

export type ListingParamPatch = Partial<ListingParams>;

export function useListingParams(defaultSort: SortValue = "featured") {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const params = useMemo<ListingParams>(() => {
    const list = (key: string) =>
      (searchParams.get(key) || "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    const sort = searchParams.get("sort") as SortValue | null;
    const max = Number(searchParams.get("max"));
    return {
      brand: searchParams.get("brand") || "",
      model: searchParams.get("model") || "",
      year: searchParams.get("year") || "",
      cats: list("cat"),
      subs: list("sub"),
      q: searchParams.get("q") || "",
      sort: sort && SORT_VALUES.includes(sort) ? sort : defaultSort,
      stock: searchParams.get("stock") === "1",
      max: Number.isFinite(max) && max > 0 ? Math.round(max) : 0,
    };
  }, [defaultSort, searchParams]);

  const update = useCallback(
    (patch: ListingParamPatch) => {
      const next = new URLSearchParams(searchParams.toString());
      const setOrDelete = (key: string, value: string) => {
        if (value) next.set(key, value);
        else next.delete(key);
      };
      if (patch.brand !== undefined) setOrDelete("brand", patch.brand);
      if (patch.model !== undefined) setOrDelete("model", patch.model);
      if (patch.year !== undefined) setOrDelete("year", patch.year);
      if (patch.cats !== undefined) setOrDelete("cat", patch.cats.join(","));
      if (patch.subs !== undefined) setOrDelete("sub", patch.subs.join(","));
      if (patch.q !== undefined) setOrDelete("q", patch.q.trim());
      if (patch.sort !== undefined)
        setOrDelete("sort", patch.sort === defaultSort ? "" : patch.sort);
      if (patch.stock !== undefined) setOrDelete("stock", patch.stock ? "1" : "");
      if (patch.max !== undefined) setOrDelete("max", patch.max > 0 ? String(patch.max) : "");
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [defaultSort, pathname, router, searchParams],
  );

  return { params, update };
}

/**
 * Local state for inputs that should feel instant but write to the URL
 * debounced (search text, price slider). External URL changes
 * (back/forward, shared link, clear-all) flow back into the input;
 * our own debounced writes do not fight the typing.
 */
export function useDebouncedParam<T extends string | number>(
  paramValue: T,
  write: (value: T) => void,
  delay = 400,
) {
  const [value, setValueState] = useState<T>(paramValue);
  const timer = useRef<number | undefined>(undefined);
  const lastWritten = useRef<T>(paramValue);
  const writeRef = useRef(write);
  useEffect(() => {
    writeRef.current = write;
  }, [write]);

  useEffect(() => {
    if (paramValue !== lastWritten.current) {
      lastWritten.current = paramValue;
      setValueState(paramValue);
    }
  }, [paramValue]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setValue = useCallback(
    (next: T) => {
      setValueState(next);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        lastWritten.current = next;
        writeRef.current(next);
      }, delay);
    },
    [delay],
  );

  /** Cancel any pending write and set + write immediately (clear-all). */
  const reset = useCallback((next: T) => {
    window.clearTimeout(timer.current);
    lastWritten.current = next;
    setValueState(next);
    writeRef.current(next);
  }, []);

  /**
   * Set locally without writing, for callers that fold this value into
   * a larger single URL patch (two writes in one tick would race).
   */
  const syncLocal = useCallback((next: T) => {
    window.clearTimeout(timer.current);
    lastWritten.current = next;
    setValueState(next);
  }, []);

  return { value, setValue, reset, syncLocal };
}

const carKey = (car: Fitment) =>
  JSON.stringify({ brand: car.brand || "", model: car.model || "", year: car.year || "" });

/**
 * Car selection for a listing page, URL-first. `fixedBrand` is the
 * brand page, where the slug is the brand and only model/year travel
 * in the URL. Returns the effective car plus apply/clear handlers for
 * the FitmentBar (which itself persists the choice to localStorage).
 */
export function useCarUrlSync(
  params: ListingParams,
  update: (patch: ListingParamPatch) => void,
  fixedBrand = "",
) {
  const { fitment, setFitment } = useStore();
  const seeded = useRef(false);
  const pending = useRef<{ key: string; at: number } | null>(null);

  const hasUrlCar = fixedBrand
    ? Boolean(params.model || params.year)
    : Boolean(params.brand);
  const urlCar: Fitment = {
    brand: fixedBrand || params.brand,
    model: params.model,
    year: params.year,
  };
  const savedMatches = fixedBrand
    ? fitment.brand === fixedBrand
    : Boolean(fitment.brand);
  // Once this mount has seen a URL car, a later URL without one is an
  // explicit "no car" (clear/back/forward), not a cue to fall back to
  // the saved car again.
  const [hadUrlCar, setHadUrlCar] = useState(hasUrlCar);
  if (hasUrlCar && !hadUrlCar) setHadUrlCar(true);
  const car: Fitment = hasUrlCar
    ? urlCar
    : hadUrlCar
      ? fixedBrand
        ? { brand: fixedBrand }
        : {}
      : savedMatches
        ? {
            brand: fixedBrand || fitment.brand,
            model: fitment.model || "",
            year: fitment.year || "",
          }
        : fixedBrand
          ? { brand: fixedBrand }
          : {};

  // Fallback seed, once per mount: a saved car with no URL car is
  // written into the URL so refresh/share keep it. An explicit URL
  // car never reaches this branch, so it always wins.
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    if (hasUrlCar || !savedMatches) return;
    if (fixedBrand && !fitment.model && !fitment.year) return;
    update({
      ...(fixedBrand ? {} : { brand: fitment.brand || "" }),
      model: fitment.model || "",
      year: fitment.year || "",
    });
    // Mount-only seed; later param/fitment changes are user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back/forward or a shared link changed the URL car: mirror it into
  // the saved car so the fitment bar, fit chips and checkout agree.
  useEffect(() => {
    if (!hasUrlCar) {
      // A clear we issued has landed in the URL; stop guarding it.
      if (pending.current?.key === carKey({})) pending.current = null;
      return;
    }
    if (pending.current !== null) {
      if (carKey(urlCar) === pending.current.key) pending.current = null;
      // Our own write is still in flight; the guard expires so a later
      // external URL change (back/shared link) always syncs.
      else if (
        carKey(fitment) === pending.current.key &&
        Date.now() - pending.current.at < 1500
      )
        return;
    }
    if (carKey(fitment) !== carKey(urlCar)) setFitment(urlCar);
  });

  /** Guard a car change the caller folds into its own larger URL patch. */
  const guardCar = useCallback(
    (next: Fitment) => {
      const applied: Fitment = next.brand
        ? { brand: fixedBrand || next.brand, model: next.model || "", year: next.year || "" }
        : {};
      pending.current = { key: carKey(applied), at: Date.now() };
    },
    [fixedBrand],
  );

  const applyCar = useCallback(
    (next: Fitment) => {
      const applied: Fitment = next.brand
        ? { brand: fixedBrand || next.brand, model: next.model || "", year: next.year || "" }
        : {};
      guardCar(applied);
      update({
        ...(fixedBrand ? {} : { brand: applied.brand || "" }),
        model: applied.model || "",
        year: applied.year || "",
      });
    },
    [fixedBrand, guardCar, update],
  );

  const clearCar = useCallback(() => {
    guardCar({});
    setFitment({});
    update({ ...(fixedBrand ? {} : { brand: "" }), model: "", year: "" });
  }, [fixedBrand, guardCar, setFitment, update]);

  return { car, applyCar, clearCar, guardCar };
}

export interface ListingFilterState {
  cats: string[];
  subs: string[];
  stock: boolean;
  max: number;
}

/**
 * The one filter panel: Collection checkboxes with counts from
 * `countBase` (the car-filtered list, so counts describe what picking
 * the collection would actually show), Subcategory only when a chosen
 * collection has subcategories, In Stock, Max price, clear-all.
 * Rendered in the desktop sidebar and again in the mobile sheet.
 */
export function ListingFiltersPanel({
  countBase,
  state,
  maxCeil,
  onToggleCat,
  onToggleSub,
  onStock,
  onMax,
  onClear,
}: {
  countBase: Product[];
  state: ListingFilterState;
  maxCeil: number;
  onToggleCat: (slug: string, checked: boolean) => void;
  onToggleSub: (slug: string, checked: boolean) => void;
  onStock: (checked: boolean) => void;
  onMax: (value: number) => void;
  onClear: () => void;
}) {
  const { L, categories, money, subcategories, t } = useStore();
  const visibleSubcategories = subcategories.filter(
    (category) => category.parentSlug && state.cats.includes(category.parentSlug),
  );
  const categoryCount = (slug: string) =>
    countBase.filter((product) => product.category === slug).length;
  const subcategoryCount = (slug: string) =>
    countBase.filter((product) => product.subcategory === slug).length;

  return (
    <>
      <div className="f-group">
        <h4>{t("collection")}</h4>
        {categories.map((category) => (
          <label className="check" key={category.slug}>
            <input
              type="checkbox"
              value={category.slug}
              checked={state.cats.includes(category.slug)}
              onChange={(event) => onToggleCat(category.slug, event.target.checked)}
            />
            <span>{L(asRecord(category), "name")}</span>
            <small className="check-count">{categoryCount(category.slug)}</small>
          </label>
        ))}
      </div>
      {visibleSubcategories.length ? (
        <div className="f-group">
          <h4>{t("subcategory")}</h4>
          {visibleSubcategories.map((category) => (
            <label className="check" key={category.slug}>
              <input
                type="checkbox"
                value={category.slug}
                checked={state.subs.includes(category.slug)}
                onChange={(event) => onToggleSub(category.slug, event.target.checked)}
              />
              <span>{L(asRecord(category), "name")}</span>
              <small className="check-count">{subcategoryCount(category.slug)}</small>
            </label>
          ))}
        </div>
      ) : null}
      <div className="f-group">
        <h4>{t("availability")}</h4>
        <label className="check">
          <input
            type="checkbox"
            checked={state.stock}
            onChange={(event) => onStock(event.target.checked)}
          />
          <span>{t("inStockOnly")}</span>
        </label>
        <label className="max-label">
          {t("maxPrice")}: <b>{money(state.max || maxCeil)}</b>
        </label>
        <input
          type="range"
          min={Math.min(300, maxCeil)}
          max={maxCeil}
          step={50}
          value={state.max || maxCeil}
          onChange={(event) => onMax(Number(event.target.value))}
          aria-label={t("maxPrice")}
        />
      </div>
      <button className="btn ghost block" type="button" onClick={onClear}>
        {t("clearFilters")}
      </button>
    </>
  );
}

export function ListingFiltersSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useStore();
  useEffect(() => {
    if (!open) return;
    document.body.classList.add("no-scroll");
    return () => document.body.classList.remove("no-scroll");
  }, [open ]);
  return (
    <>
      <div className={`sheet-overlay ${open ? "open" : ""}`} onClick={onClose} />
      <div
        className={`bottom-sheet ${open ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={t("filters")}
      >
        <div className="sheet-head">
          <h3 className="display">{t("filters")}</h3>
          <button className="icon-btn" type="button" onClick={onClose} aria-label={t("close")}>
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        <div className="sheet-foot">
          <button className="btn block" type="button" onClick={onClose}>
            {t("applyFilters")}
          </button>
        </div>
      </div>
    </>
  );
}

export function FiltersButton({
  activeCount,
  onClick,
}: {
  activeCount: number;
  onClick: () => void;
}) {
  const { t } = useStore();
  return (
    <button className="btn ghost filters-btn" type="button" onClick={onClick}>
      {t("filters")}
      {activeCount ? <span className="filters-count">{activeCount}</span> : null}
    </button>
  );
}

export interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

/** Active-filter chips with per-chip removal and one clear-all. */
export function ActiveFilterChips({
  chips,
  onClearAll,
}: {
  chips: FilterChip[];
  onClearAll: () => void;
}) {
  const { t } = useStore();
  if (!chips.length) return null;
  return (
    <div className="active-filters" aria-label={t("activeFilters")}>
      {chips.map((chip) => (
        <span className="filter-chip" key={chip.key}>
          {chip.label}
          <button
            type="button"
            aria-label={`${t("removeFilter")}: ${chip.label}`}
            onClick={chip.onRemove}
          >
            ✕
          </button>
        </span>
      ))}
      <button className="btn ghost small" type="button" onClick={onClearAll}>
        {t("clearAllFilters")}
      </button>
    </div>
  );
}
