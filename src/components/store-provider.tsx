"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { currencies, type CurrencyCode } from "@/config/store";

/**
 * Guest state kept on this device: cart lines, wishlist ids, display currency.
 * After sign-in (not built yet) these merge into the account.
 * Only ids and quantities are stored; prices always come from the server.
 */

export type CartLine = { variantId: string; productId: string; qty: number };

type Toast = { id: number; title: string; body?: string; href?: string; action?: string };

type StoreState = {
  ready: boolean;
  cart: CartLine[];
  cartCount: number;
  addToCart: (line: CartLine) => void;
  setQty: (variantId: string, qty: number) => void;
  removeLine: (variantId: string) => void;
  /** After an order is placed (the server cart is already empty). */
  clearCart: () => void;
  wishlist: string[];
  toggleWish: (productId: string) => boolean;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  showToast: (t: Omit<Toast, "id">) => void;
  dismissToast: () => void;
};

const Ctx = createContext<StoreState | null>(null);
/**
 * The toast and the currency have their own contexts: showing a toast re-renders only the
 * toaster, and a price re-renders only when the currency changes (not on every bag change).
 */
const ToastCtx = createContext<Toast | null>(null);
const CurrencyCtx = createContext<CurrencyCode>("GBP");
type StoreActions = Pick<StoreState, "addToCart" | "setQty" | "removeLine" | "clearCart" | "setCurrency" | "showToast" | "dismissToast">;
/** Actions never change, so buttons that only add to the bag never re-render because of it. */
const ActionsCtx = createContext<StoreActions | null>(null);

const KEY = "store:v1";

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { cart?: CartLine[]; wishlist?: string[]; currency?: CurrencyCode };
  } catch {
    return null;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [currency, setCurrencyState] = useState<CurrencyCode>("GBP");
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const saved = read();
    /* eslint-disable react-hooks/set-state-in-effect -- hydrating device storage after mount */
    if (saved?.cart) setCart(saved.cart.filter((l) => l && typeof l.variantId === "string"));
    if (saved?.wishlist) setWishlist(saved.wishlist.filter((x) => typeof x === "string"));
    if (saved?.currency && saved.currency in currencies) setCurrencyState(saved.currency);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ cart, wishlist, currency }));
    } catch {
      /* storage unavailable: state still works for this visit */
    }
  }, [cart, wishlist, currency, ready]);

  const addToCart = useCallback((line: CartLine) => {
    setCart((prev) => {
      const found = prev.find((l) => l.variantId === line.variantId);
      if (found) return prev.map((l) => (l === found ? { ...l, qty: Math.min(20, l.qty + line.qty) } : l));
      return [...prev, line];
    });
  }, []);

  const setQty = useCallback((variantId: string, qty: number) => {
    setCart((prev) => prev.map((l) => (l.variantId === variantId ? { ...l, qty: Math.max(1, Math.min(20, qty)) } : l)));
  }, []);

  const removeLine = useCallback((variantId: string) => {
    setCart((prev) => prev.filter((l) => l.variantId !== variantId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWish = useCallback(
    (productId: string) => {
      const has = wishlist.includes(productId);
      setWishlist((prev) => (has ? prev.filter((x) => x !== productId) : [...prev, productId]));
      return !has;
    },
    [wishlist],
  );

  const showToast = useCallback((t: Omit<Toast, "id">) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ ...t, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const value = useMemo<StoreState>(
    () => ({
      ready,
      cart,
      cartCount: cart.reduce((n, l) => n + l.qty, 0),
      addToCart,
      setQty,
      removeLine,
      clearCart,
      wishlist,
      toggleWish,
      currency,
      setCurrency: setCurrencyState,
      showToast,
      dismissToast,
    }),
    [ready, cart, addToCart, setQty, removeLine, clearCart, wishlist, toggleWish, currency, showToast, dismissToast],
  );

  const actions = useMemo<StoreActions>(
    () => ({ addToCart, setQty, removeLine, clearCart, setCurrency: setCurrencyState, showToast, dismissToast }),
    [addToCart, setQty, removeLine, clearCart, showToast, dismissToast],
  );

  return (
    <Ctx.Provider value={value}>
      <ActionsCtx.Provider value={actions}>
        <CurrencyCtx.Provider value={currency}>
          <ToastCtx.Provider value={toast}>{children}</ToastCtx.Provider>
        </CurrencyCtx.Provider>
      </ActionsCtx.Provider>
    </Ctx.Provider>
  );
}

export function useStoreActions() {
  const ctx = useContext(ActionsCtx);
  if (!ctx) throw new Error("useStoreActions must be used inside StoreProvider");
  return ctx;
}

/** The toast on screen (only the toaster needs it). */
export function useToast() {
  return useContext(ToastCtx);
}

/** The shopper's display currency (prices only need this, not the whole store state). */
export function useCurrency() {
  return useContext(CurrencyCtx);
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
