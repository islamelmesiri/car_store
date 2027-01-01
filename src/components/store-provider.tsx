"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { trackWhatsAppClick } from "@/lib/analytics";
import { localized, translate, type TranslationKey } from "@/lib/i18n";
import {
  DEFAULT_STORE,
  cloneStore,
  loadStore,
  saveStore,
  visible,
} from "@/lib/store-data";
import {
  fetchStoreFromSupabase,
  isSupabaseConfigured,
  subscribeToStoreChanges,
} from "@/lib/supabase";
import { useHydrated } from "@/lib/use-local-storage";
import type { Brand, CartItem, Category, Fitment, Lang, Product, StoreData } from "@/types/store";

interface LightboxState {
  src: string;
  alt: string;
}

interface StoreContextValue {
  store: StoreData;
  ready: boolean;
  lang: Lang;
  isAr: boolean;
  setLang: (lang: Lang) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  L: (obj: Record<string, unknown> | null | undefined, field: string) => string;
  money: (value: number) => string;
  brands: Brand[];
  categories: Category[];
  subcategories: Category[];
  products: Product[];
  brandBySlug: (slug?: string) => Brand | undefined;
  categoryBySlug: (slug?: string) => Category | undefined;
  productBySlug: (slug?: string) => Product | undefined;
  brandName: (slug: string) => string;
  categoryName: (slug: string) => string;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  shippingFee: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (id: string, qty?: number, option?: string, openDrawer?: boolean) => boolean;
  setQty: (key: string, qty: number) => void;
  removeLine: (key: string) => void;
  clearCart: () => void;
  cartLines: () => string[];
  orderWhatsApp: () => void;
  fitment: Fitment;
  setFitment: (fitment: Fitment) => void;
  favorites: string[];
  favoritesCount: number;
  isFavorite: (id: string) => boolean;
  toggleFavorite: (id: string) => void;
  quickView: Product | null;
  setQuickView: (product: Product | null) => void;
  toast: (message: string) => void;
  toastMessage: string;
  lightbox: LightboxState | null;
  setLightbox: (lightbox: LightboxState | null) => void;
  waLink: (message: string) => string;
  refreshStore: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const LANG_SESSION_KEY = "za_lang_session";
const LANG_SESSION_MS = 30 * 60 * 1000;

function readSessionLang(): Lang {
  try {
    window.localStorage.removeItem("za_lang");
    const raw = window.sessionStorage.getItem(LANG_SESSION_KEY);
    const saved = raw ? (JSON.parse(raw) as { lang?: unknown; expiresAt?: unknown }) : null;
    if (
      saved &&
      (saved.lang === "ar" || saved.lang === "en") &&
      typeof saved.expiresAt === "number" &&
      saved.expiresAt > Date.now()
    ) {
      return saved.lang;
    }
    window.sessionStorage.removeItem(LANG_SESSION_KEY);
  } catch {
    // A new visit always starts in English when session storage is unavailable.
  }
  return "en";
}

function saveSessionLang(lang: Lang) {
  try {
    window.localStorage.removeItem("za_lang");
    window.sessionStorage.setItem(
      LANG_SESSION_KEY,
      JSON.stringify({ lang, expiresAt: Date.now() + LANG_SESSION_MS }),
    );
  } catch {
    // The in-memory choice still applies for this page view.
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  // Remount once after hydration so localStorage-backed state can be read in
  // state initializers without a server/client markup mismatch.
  return (
    <StoreProviderInner key={hydrated ? "client" : "server"} hydrated={hydrated}>
      {children}
    </StoreProviderInner>
  );
}

function StoreProviderInner({ children, hydrated }: { children: ReactNode; hydrated: boolean }) {
  const [store, setStore] = useState<StoreData>(() =>
    hydrated ? loadStore() : cloneStore(DEFAULT_STORE),
  );
  const ready = hydrated;
  const [lang, setLangState] = useState<Lang>(() => (hydrated ? readSessionLang() : "en"));
  const [cart, setCart] = useState<CartItem[]>(() =>
    hydrated ? readJSON<CartItem[]>("za_cart", []) : [],
  );
  const [savedFitment, setFitmentState] = useState<Fitment>(() =>
    hydrated ? readJSON<Fitment>("za_fitment", {}) : {},
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() =>
    hydrated ? readJSON<string[]>("za_favorites", []) : [],
  );
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [toastMessage, setToastMessage] = useState("");
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const isAr = lang === "ar";
  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );
  const L = useCallback(
    (obj: Record<string, unknown> | null | undefined, field: string) => localized(lang, obj, field),
    [lang],
  );
  const money = useCallback(
    (value: number) =>
      isAr
        ? `${Number(value).toLocaleString("ar-EG")} ج.م`
        : `${store.settings.currency} ${Number(value).toLocaleString("en-US")}`,
    [isAr, store.settings.currency],
  );

  const brands = useMemo(() => visible(store.brands), [store.brands]);
  const categories = useMemo(
    () => visible(store.categories).filter((category) => !category.parentSlug),
    [store.categories],
  );
  const subcategories = useMemo(
    () => visible(store.categories).filter((category) => Boolean(category.parentSlug)),
    [store.categories],
  );
  const products = useMemo(() => visible(store.products), [store.products]);

  // A car saved before a brand/model was temporarily hidden must not keep
  // filtering the shop or checkout after the update.
  const fitment = useMemo<Fitment>(() => {
    if (!savedFitment.brand) return savedFitment;
    const brand = brands.find((item) => item.slug === savedFitment.brand);
    if (!brand) return {};
    if (savedFitment.model && !brand.models.includes(savedFitment.model)) {
      return { ...savedFitment, model: "" };
    }
    return savedFitment;
  }, [brands, savedFitment]);

  useEffect(() => {
    if (!hydrated) return;
    if (JSON.stringify(fitment) !== JSON.stringify(savedFitment)) {
      window.localStorage.setItem("za_fitment", JSON.stringify(fitment));
    }
  }, [fitment, hydrated, savedFitment]);

  const brandBySlug = useCallback(
    (slug?: string) => store.brands.find((brand) => brand.slug === slug),
    [store.brands],
  );
  const categoryBySlug = useCallback(
    (slug?: string) => store.categories.find((category) => category.slug === slug),
    [store.categories],
  );
  const productBySlug = useCallback(
    (slug?: string) => products.find((product) => product.slug === slug),
    [products],
  );
  const brandName = useCallback(
    (slug: string) => {
      const brand = brandBySlug(slug);
      return brand ? L(brand as unknown as Record<string, unknown>, "name") : slug;
    },
    [L, brandBySlug],
  );
  const categoryName = useCallback(
    (slug: string) => {
      const category = categoryBySlug(slug);
      return category ? L(category as unknown as Record<string, unknown>, "name") : slug;
    },
    [L, categoryBySlug],
  );

  const toast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current);
    setToastMessage(message);
    toastTimer.current = window.setTimeout(() => setToastMessage(""), 2800);
  }, []);

  useEffect(() => {
    if (!hydrated || !isSupabaseConfigured) return;
    const isPreview = new URLSearchParams(window.location.search).get("preview") === "1";
    if (isPreview) return;

    let cancelled = false;
    fetchStoreFromSupabase()
      .then((remote) => {
        if (!cancelled && remote) {
          setStore(remote);
          saveStore(remote);
        }
      })
      .catch(() => undefined);

    const unsubscribe = subscribeToStoreChanges((remote) => {
      setStore(remote);
      saveStore(remote);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [hydrated]);

  useEffect(() => {
    const colors = store.settings.colors || ({} as StoreData["settings"]["colors"]);
    const root = document.documentElement;
    if (colors.bg) root.style.setProperty("--bg", colors.bg);
    if (colors.surface) root.style.setProperty("--surface", colors.surface);
    if (colors.graphite) root.style.setProperty("--graphite", colors.graphite);
    if (colors.text) root.style.setProperty("--text", colors.text);
    if (colors.muted) root.style.setProperty("--muted", colors.muted);
    if (colors.accent) root.style.setProperty("--red", colors.accent);
    root.lang = lang;
    root.dir = isAr ? "rtl" : "ltr";
    root.dataset.sessionLang = lang;
    delete root.dataset.langPending;
  }, [isAr, lang, store.settings.colors]);

  // Language is a browsing-session choice: it survives refresh and internal
  // navigation, ends with the tab/session, and expires after 30 minutes
  // without activity so a later visit starts in English again.
  useEffect(() => {
    if (!hydrated) return;
    saveSessionLang(lang);
    let lastRenewal = Date.now();
    const renew = () => {
      if (Date.now() - lastRenewal < 60_000) return;
      lastRenewal = Date.now();
      saveSessionLang(lang);
    };
    const checkExpiry = () => {
      if (readSessionLang() !== lang) setLangState("en");
    };
    const timer = window.setInterval(checkExpiry, 60_000);
    window.addEventListener("pointerdown", renew, { passive: true });
    window.addEventListener("keydown", renew);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", renew);
      window.removeEventListener("keydown", renew);
    };
  }, [hydrated, lang]);

  useEffect(() => {
    document.body.classList.toggle("no-scroll", cartOpen || Boolean(lightbox) || Boolean(quickView));
    return () => document.body.classList.remove("no-scroll");
  }, [cartOpen, lightbox, quickView]);

  const setLang = useCallback((next: Lang) => {
    saveSessionLang(next);
    setLangState(next);
  }, []);

  const persistCart = useCallback((next: CartItem[]) => {
    setCart(next);
    window.localStorage.setItem("za_cart", JSON.stringify(next));
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const cartSubtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const product = products.find((candidate) => candidate.id === item.id);
        return sum + (product ? product.price * item.qty : 0);
      }, 0),
    [cart, products],
  );
  const shippingFee =
    cart.length === 0 || cartSubtotal >= store.settings.freeShippingOver
      ? 0
      : store.settings.shippingFee;

  const addToCart = useCallback(
    (id: string, qty = 1, option = "", openDrawer = true) => {
      const product = products.find((candidate) => candidate.id === id);
      if (!product || product.stock <= 0) {
        toast(t("unavailable"));
        return false;
      }
      const key = `${id}|${option}`;
      const existing = cart.find((item) => item.key === key);
      const next = existing
        ? cart.map((item) =>
            item.key === key ? { ...item, qty: Math.min(item.qty + qty, product.stock) } : item,
          )
        : [...cart, { key, id, qty: Math.min(qty, product.stock), option }];
      persistCart(next);
      // Animation + cart badge are the confirmation; never auto-open the drawer.
      void openDrawer;
      return true;
    },
    [cart, persistCart, products, t, toast],
  );

  const setQty = useCallback(
    (key: string, qty: number) => {
      const next = cart.map((item) => {
        if (item.key !== key) return item;
        const product = products.find((candidate) => candidate.id === item.id);
        return { ...item, qty: Math.max(1, Math.min(qty, product ? product.stock : qty)) };
      });
      persistCart(next);
    },
    [cart, persistCart, products],
  );

  const removeLine = useCallback(
    (key: string) => persistCart(cart.filter((item) => item.key !== key)),
    [cart, persistCart],
  );
  const clearCart = useCallback(() => persistCart([]), [persistCart]);

  const cartLines = useCallback(
    () =>
      cart
        .map((item) => {
          const product = products.find((candidate) => candidate.id === item.id);
          if (!product) return "";
          const name = L(product as unknown as Record<string, unknown>, "name");
          return `• ${name}${item.option ? ` (${item.option})` : ""} × ${item.qty} = ${money(product.price * item.qty)}`;
        })
        .filter(Boolean),
    [L, cart, money, products],
  );

  const waLink = useCallback(
    (message: string) =>
      `https://wa.me/${store.settings.whatsapp}?text=${encodeURIComponent(message)}`,
    [store.settings.whatsapp],
  );

  const orderWhatsApp = useCallback(() => {
    if (!cart.length) {
      toast(t("emptyCart"));
      return;
    }
    const message = `${isAr ? "طلب جديد من" : "New order from"} ${store.settings.storeName}:\n${cartLines().join("\n")}\n${t("shipping")}: ${shippingFee === 0 ? t("free") : money(shippingFee)}\n${t("totalCod")}: ${money(cartSubtotal + shippingFee)}`;
    trackWhatsAppClick(window.location.pathname);
    window.open(waLink(message), "_blank", "noopener,noreferrer");
  }, [cart.length, cartLines, cartSubtotal, isAr, money, shippingFee, store.settings.storeName, t, toast, waLink]);

  const setFitment = useCallback((next: Fitment) => {
    setFitmentState(next);
    window.localStorage.setItem("za_fitment", JSON.stringify(next));
  }, []);

  const isFavorite = useCallback((id: string) => favorites.includes(id), [favorites]);
  const toggleFavorite = useCallback(
    (id: string) => {
      const next = favorites.includes(id)
        ? favorites.filter((item) => item !== id)
        : [...favorites, id];
      setFavorites(next);
      window.localStorage.setItem("za_favorites", JSON.stringify(next));
    },
    [favorites],
  );

  const refreshStore = useCallback(() => {
    if (!isSupabaseConfigured) {
      setStore(loadStore());
      return;
    }
    fetchStoreFromSupabase()
      .then((remote) => {
        if (remote) {
          setStore(remote);
          saveStore(remote);
        } else {
          setStore(loadStore());
        }
      })
      .catch(() => setStore(loadStore()));
  }, []);

  const value: StoreContextValue = {
    store,
    ready,
    lang,
    isAr,
    setLang,
    t,
    L,
    money,
    brands,
    categories,
    subcategories,
    products,
    brandBySlug,
    categoryBySlug,
    productBySlug,
    brandName,
    categoryName,
    cart,
    cartCount,
    cartSubtotal,
    shippingFee,
    cartOpen,
    setCartOpen,
    addToCart,
    setQty,
    removeLine,
    clearCart,
    cartLines,
    orderWhatsApp,
    fitment,
    setFitment,
    toast,
    toastMessage,
    lightbox,
    setLightbox,
    waLink,
    refreshStore,
    favorites,
    favoritesCount: favorites.filter((id) => products.some((p) => p.id === id)).length,
    isFavorite,
    toggleFavorite,
    quickView,
    setQuickView,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside StoreProvider");
  return context;
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
}
