"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ShoppingBag, Trash2 } from "lucide-react";
import { SunglassesArtwork } from "@/components/SunglassesArtwork";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { formatINR, getMessages, normalizeLocale, pickLocalized } from "@/lib/i18n";
import type { CartItem } from "@/lib/types";

export default function AccountWishlistPage() {
  const params = useParams<{ locale: string }>();
  const router = useRouter();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const { customer, loading } = useAuth();
  const { addItem, items: cartItems, hydrated, startBuyNow } = useCart();

  const [items, setItems] = useState<Omit<CartItem, "quantity">[]>([]);
  const [fetching, setFetching] = useState(true);

  const load = async () => {
    setFetching(true);
    try {
      const res = await fetch("/api/v1/wishlist", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items ?? []);
      }
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (customer) load();
    else if (!loading) setFetching(false);
  }, [customer, loading]);

  const handleRemove = async (variantId: string) => {
    await fetch(`/api/v1/wishlist/${variantId}`, { method: "DELETE" });
    await load();
  };

  const handleAddToCart = (item: Omit<CartItem, "quantity">) => {
    if (cartItems.some((cartItem) => cartItem.productVariantId === item.productVariantId)) {
      router.push(`/${locale}/cart`);
      return;
    }
    addItem(item, 1);
  };

  const handleBuyNow = (item: Omit<CartItem, "quantity">) => {
    startBuyNow(item, 1);
    router.push(`/${locale}/checkout?mode=buy-now`);
  };

  if (loading || fetching) {
    return <p className="text-sm text-slate-500">Loading wishlist...</p>;
  }

  if (!customer) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border bg-white p-10 text-center">
        <p className="font-semibold text-slate-900">
          {messages.account.loginRequired}
        </p>
        <Link
          href={`/${locale}/login`}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white"
        >
          {messages.auth.loginButton}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">
        {messages.account.wishlist}
      </h1>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {messages.account.emptyWishlist}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.productVariantId}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4"
            >
              <Link
                href={`/${locale}/products/${item.slug}`}
                className="flex aspect-[4/3] items-center justify-center rounded-xl bg-slate-100 p-4"
              >
                <SunglassesArtwork
                  frameType={item.frameType}
                  frameHex={item.frameHex}
                  lensHex={item.lensHex}
                />
              </Link>
              <Link
                href={`/${locale}/products/${item.slug}`}
                className="mt-3 text-sm font-bold text-slate-900 hover:underline"
              >
                {pickLocalized(locale, item.nameEn, item.nameHi)}
              </Link>
              <p className="text-xs text-slate-500">{item.variantLabel}</p>
              <p className="mt-1 text-base font-extrabold text-slate-900">
                {formatINR(item.unitPrice, locale)}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={
                    !hydrated ||
                    (!cartItems.some(
                      (cartItem) =>
                        cartItem.productVariantId === item.productVariantId
                    ) &&
                      item.maxStock <= 0)
                  }
                  onClick={() => handleAddToCart(item)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-amber-400 px-2 text-[11px] font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40 sm:text-xs"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>
                    {cartItems.some(
                      (cartItem) =>
                        cartItem.productVariantId === item.productVariantId
                    )
                      ? messages.product.viewCart
                      : messages.product.addToCart}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={item.maxStock <= 0}
                  onClick={() => handleBuyNow(item)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-slate-900 px-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  {messages.product.buyNow}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleRemove(item.productVariantId)}
                className="mt-2 inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-xl border border-slate-200 text-xs font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                aria-label={messages.account.delete}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{messages.account.delete}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
