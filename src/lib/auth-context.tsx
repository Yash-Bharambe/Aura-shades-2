"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useCart } from "@/lib/cart-context";

export interface PublicCustomer {
  customerId: string;
  name: string;
  mobile: string;
  email: string;
  mobileVerified: boolean;
  emailVerified: boolean;
  whatsappOptIn: boolean;
  createdAt: string;
}

interface AuthContextValue {
  customer: PublicCustomer | null;
  loading: boolean;
  refreshCustomer: () => Promise<PublicCustomer | null>;
  mergeLocalCart: () => Promise<void>;
  setCustomer: (c: PublicCustomer | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { items, replaceItems } = useCart();
  const [customer, setCustomer] = useState<PublicCustomer | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCustomer = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/account/me", { cache: "no-store" });
      const data = await res.json();
      setCustomer(data.customer ?? null);
      return data.customer ?? null;
    } catch {
      setCustomer(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCustomer();
  }, [refreshCustomer]);

  const mergeLocalCart = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/cart/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({
            productVariantId: i.productVariantId,
            quantity: i.quantity,
          })),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items)) {
          replaceItems(data.items);
        }
      }
    } catch {
      // Non-fatal
    }
  }, [items, replaceItems]);

  const logout = useCallback(async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setCustomer(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ customer, loading, refreshCustomer, mergeLocalCart, setCustomer, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
