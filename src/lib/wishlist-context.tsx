"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useAuth } from "@/lib/auth-context";

interface WishlistContextValue {
  variantIds: string[];
  loading: boolean;
  loadFailed: boolean;
  toggleWishlist: (variantId: string, isSaved: boolean) => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { customer, loading: authLoading } = useAuth();
  const [variantIds, setVariantIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) return;
    if (!customer) {
      setVariantIds([]);
      setLoadFailed(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadFailed(false);
    setVariantIds([]);
    fetch("/api/v1/wishlist", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Wishlist request failed.");
        const data = await response.json();
        if (!cancelled) {
          setVariantIds(Array.isArray(data.variantIds) ? data.variantIds : []);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, customer?.customerId]);

  const toggleWishlist = useCallback(
    async (variantId: string, isSaved: boolean) => {
      if (!customer) throw new Error("Login is required to update wishlist.");
      const response = await fetch(`/api/v1/wishlist/${variantId}`, {
        method: isSaved ? "DELETE" : "PUT",
      });
      if (!response.ok) throw new Error("Wishlist update failed.");

      setVariantIds((current) =>
        isSaved
          ? current.filter((id) => id !== variantId)
          : current.includes(variantId)
            ? current
            : [...current, variantId]
      );
      setLoadFailed(false);
    },
    [customer]
  );

  return (
    <WishlistContext.Provider
      value={{ variantIds, loading, loadFailed, toggleWishlist }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used inside WishlistProvider");
  }
  return context;
}
