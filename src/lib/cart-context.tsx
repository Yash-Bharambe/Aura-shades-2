"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { CartItem } from "@/lib/types";

const STORAGE_KEY = "aura_shades_cart_v1";
const COUPON_KEY = "aura_shades_coupon_v1";

interface CartContextValue {
  items: CartItem[];
  couponCode: string | null;
  totalItems: number;
  subtotal: number;
  hydrated: boolean;
  addItem: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  updateQty: (productVariantId: string, quantity: number) => void;
  removeItem: (productVariantId: string) => void;
  replaceItems: (nextItems: CartItem[]) => void;
  setCouponCode: (code: string | null) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [couponCode, setCouponCodeState] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
      const savedCoupon = window.localStorage.getItem(COUPON_KEY);
      if (savedCoupon) {
        setCouponCodeState(savedCoupon);
      }
    } catch {
      // Ignore corrupt localStorage gracefully
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [items, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (couponCode) {
        window.localStorage.setItem(COUPON_KEY, couponCode);
      } else {
        window.localStorage.removeItem(COUPON_KEY);
      }
    } catch {
      // Ignore quota errors gracefully
    }
  }, [couponCode, hydrated]);

  const addItem = (incoming: Omit<CartItem, "quantity">, qty = 1) => {
    setItems((prev) => {
      const existing = prev.find(
        (i) => i.productVariantId === incoming.productVariantId
      );
      const cap = Math.min(100, Math.max(0, incoming.maxStock));
      if (cap === 0) return prev;
      if (existing) {
        const nextQty = Math.min(cap, existing.quantity + qty);
        return prev.map((i) =>
          i.productVariantId === incoming.productVariantId
            ? { ...i, ...incoming, quantity: nextQty }
            : i
        );
      }
      return [...prev, { ...incoming, quantity: Math.min(cap, Math.max(1, qty)) }];
    });
  };

  const updateQty = (productVariantId: string, quantity: number) => {
    setItems((prev) =>
      prev
        .map((i) => {
          if (i.productVariantId !== productVariantId) return i;
          const cap = Math.min(100, Math.max(0, i.maxStock));
          return { ...i, quantity: Math.min(cap, Math.max(0, quantity)) };
        })
        .filter((i) => i.quantity > 0)
    );
  };

  const removeItem = (productVariantId: string) => {
    setItems((prev) => prev.filter((i) => i.productVariantId !== productVariantId));
  };

  const replaceItems = (nextItems: CartItem[]) => {
    setItems(nextItems);
  };

  const setCouponCode = (code: string | null) => {
    setCouponCodeState(code ? code.trim().toUpperCase() : null);
  };

  const clearCart = () => {
    setItems([]);
    setCouponCodeState(null);
  };

  const value = useMemo<CartContextValue>(() => {
    const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    return {
      items,
      couponCode,
      totalItems,
      subtotal,
      hydrated,
      addItem,
      updateQty,
      removeItem,
      replaceItems,
      setCouponCode,
      clearCart,
    };
  }, [items, couponCode, hydrated]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return ctx;
}
