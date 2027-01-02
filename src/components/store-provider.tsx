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
import { buildWhatsAppLink, isRealEmail, isRealPhone, isRealWhatsApp } from "@/lib/contact-info";
import { localized, translate, type TranslationKey } from "@/lib/i18n";
import {
  DEFAULT_STORE,
  cloneStore,
  isUniversal,
  loadStore,
  productFitsCar,
  saveStore,
  visible,
} from "@/lib/store-data";
import {
  fetchStoreFromSupabase,
  isSupabaseConfigured,
  subscribeToStoreChanges,
} from "@/lib/supabase";
import {
  readLocalJSON,
  safeSetLocalStorage,
  useHydrated,
  validateCart,
  validateFavorites,
  validateFitment,
} from "@/lib/use-local-storage";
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
  /** True only when a real (non-trial) WhatsApp number is configured (ح5). */
  whatsappReady: boolean;
  emailReady: boolean;
  phoneReady: boolean;
  refreshStore: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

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
  const [rawCart, setRawCart] = useState<CartItem[]>(() =>
    hydrated ? readLocalJSON("za_cart", [], validateCart) : [],
  );
  const [savedFitment, setFitmentState] = useState<Fitment>(() =>
    hydrated ? readLocalJSON("za_fitment", {}, validateFitment) : {},
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() =>
    hydrated ? readLocalJSON("za_favorites", [], validateFavorites) : [],
  );
  // True once the authoritative catalog is known: Supabase answered, or
  // Supabase is not configured so the bundled defaults are the catalog.
  // Destructive cart pruning waits for this so a slow fetch cannot
  // delete lines for products that only exist in the remote catalog.
  const [catalogReady, setCatalogReady] = useState(!isSupabaseConfigured);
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

  const products = useMemo(() => visible(store.products), [store.products]);
  // Dynamic pre-launch rule (audit م1): a visible brand with no visible
  // product of its own is temporarily hidden from every brand list
  // (overlay, menu, Shop by Car, fitment picker, checkout, search) and
  // reappears by itself as soon as a product fits it. No data is deleted
  // and the admin still sees every brand; a direct /cars/<slug> visit
  // still resolves through brandBySlug and shows a useful empty state.
  // Universal products do not count: one universal item must not revive
  // eleven otherwise-empty brand pages.
  const brands = useMemo(
    () =>
      visible(store.brands).filter((brand) =>
        products.some(
          (product) => !isUniversal(product) && productFitsCar(product, { brand: brand.slug }),
        ),
      ),
    [products, store.brands],
  );
  const categories = useMemo(
    () => visible(store.categories).filter((category) => !category.parentSlug),
    [store.categories],
  );
  const subcategories = useMemo(
    () => visible(store.categories).filter((category) => Boolean(category.parentSlug)),
    [store.categories],
  );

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
      safeSetLocalStorage("za_fitment", JSON.stringify(fitment));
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
          if (!window.location.pathname.startsWith("/admin")) saveStore(remote);
          setCatalogReady(true);
        }
      })
      .catch(() => undefined);

    const unsubscribe = subscribeToStoreChanges((remote) => {
      setStore(remote);
      if (!window.location.pathname.startsWith("/admin")) saveStore(remote);
      setCatalogReady(true);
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
    setRawCart(next);
    safeSetLocalStorage("za_cart", JSON.stringify(next));
  }, []);

  // Cart purification (audit م9): lines whose product was deleted,
  // hidden, or sold out — or whose chosen option no longer exists —
  // never reach the drawer, totals, or an order. Quantities clamp to
  // current stock. Display/totals always use this purified view; the
  // stored cart is only rewritten once the authoritative catalog is
  // known, so a slow Supabase fetch cannot delete remote-only lines.
  const cart = useMemo<CartItem[]>(() => {
    const purified: CartItem[] = [];
    for (const item of rawCart) {
      const product = products.find((candidate) => candidate.id === item.id);
      if (!product || product.stock <= 0) continue;
      const options = product.options || [];
      if (options.length > 1 && !options.includes(item.option)) continue;
      const option = options.length === 1 ? options[0] : item.option;
      purified.push({
        key: `${item.id}|${option}`,
        id: item.id,
        option,
        qty: Math.max(1, Math.min(item.qty, product.stock)),
      });
    }
    return purified;
  }, [products, rawCart]);

  const lastPrunedCart = useRef("");
  useEffect(() => {
    if (!hydrated || !catalogReady) return;
    const serialized = JSON.stringify(cart);
    if (serialized !== JSON.stringify(rawCart) && serialized !== lastPrunedCart.current) {
      lastPrunedCart.current = serialized;
      safeSetLocalStorage("za_cart", serialized);
    }
  }, [cart, catalogReady, hydrated, rawCart]);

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

  // Trial contact data never builds a link (audit ح5): waLink returns
  // "" until a real number arrives, and whatsappReady lets the UI hide
  // contact/order buttons instead of pointing at a zeros number.
  const whatsappReady = isRealWhatsApp(store.settings.whatsapp);
  const emailReady = isRealEmail(store.settings.email);
  const phoneReady = isRealPhone(store.settings.phone);
  const waLink = useCallback(
    (message: string) => buildWhatsAppLink(store.settings.whatsapp, message),
    [store.settings.whatsapp],
  );

  const orderWhatsApp = useCallback(() => {
    if (!cart.length) {
      toast(t("emptyCart"));
      return;
    }
    const message = `${isAr ? "طلب جديد من" : "New order from"} ${store.settings.storeName}:\n${cartLines().join("\n")}\n${t("shipping")}: ${shippingFee === 0 ? t("free") : money(shippingFee)}\n${t("totalCod")}: ${money(cartSubtotal + shippingFee)}`;
    const link = waLink(message);
    if (!link) {
      toast(t("contactWaSoon"));
      return;
    }
    trackWhatsAppClick(window.location.pathname);
    const opened = window.open(link, "_blank", "noopener,noreferrer");
    if (!opened) toast(t("waBlocked"));
  }, [cart.length, cartLines, cartSubtotal, isAr, money, shippingFee, store.settings.storeName, t, toast, waLink]);

  const setFitment = useCallback((next: Fitment) => {
    setFitmentState(next);
    safeSetLocalStorage("za_fitment", JSON.stringify(next));
  }, []);

  const isFavorite = useCallback((id: string) => favorites.includes(id), [favorites]);
  const toggleFavorite = useCallback(
    (id: string) => {
      const next = favorites.includes(id)
        ? favorites.filter((item) => item !== id)
        : [...favorites, id];
      setFavorites(next);
      safeSetLocalStorage("za_favorites", JSON.stringify(next));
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
          if (!window.location.pathname.startsWith("/admin")) saveStore(remote);
          setCatalogReady(true);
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
    whatsappReady,
    emailReady,
    phoneReady,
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
