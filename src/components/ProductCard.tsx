"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Heart } from "lucide-react";
import { SunglassesArtwork } from "@/components/SunglassesArtwork";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { useWishlist } from "@/lib/wishlist-context";
import {
  formatINR,
  pickLocalized,
  type Messages,
} from "@/lib/i18n";
import type { Locale, Product } from "@/lib/types";

interface ProductCardProps {
  product: Product;
  locale: Locale;
  messages: Messages;
}

function cleanDisplayTitle(raw: string): string {
  if (/\.(png|jpe?g|webp|gif)$/i.test(raw)) {
    return raw
      .replace(/\.(png|jpe?g|webp|gif)$/i, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim();
  }
  return raw;
}

export function ProductCard({ product, locale, messages }: ProductCardProps) {
  const router = useRouter();
  const { startBuyNow } = useCart();
  const { customer, loading: authLoading } = useAuth();
  const {
    variantIds,
    loading: wishlistLoading,
    loadFailed: wishlistLoadFailed,
    toggleWishlist,
  } = useWishlist();
  const [wishlistPending, setWishlistPending] = useState(false);
  const [wishlistSaveFailed, setWishlistSaveFailed] = useState(false);

  const defaultVariant =
    product.variants.find((v) => v.isAvailable && v.availableStock > 0) ??
    product.variants[0];

  const price = defaultVariant?.priceOverride ?? product.price;
  const mrp = defaultVariant?.mrpOverride ?? product.mrp;
  const name = cleanDisplayTitle(
    pickLocalized(locale, product.nameEn, product.nameHi)
  );
  const inStock = Boolean(
    defaultVariant && defaultVariant.isAvailable && defaultVariant.availableStock > 0
  );
  const isWishlisted = Boolean(
    defaultVariant && variantIds.includes(defaultVariant.productVariantId)
  );

  const handleWishlistToggle = async (
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!defaultVariant) return;
    if (!customer) {
      router.push(`/${locale}/login`);
      return;
    }

    setWishlistPending(true);
    setWishlistSaveFailed(false);
    try {
      await toggleWishlist(defaultVariant.productVariantId, isWishlisted);
    } catch {
      setWishlistSaveFailed(true);
    } finally {
      setWishlistPending(false);
    }
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!inStock || !defaultVariant) return;
    startBuyNow({
      productVariantId: defaultVariant.productVariantId,
      productId: product.productId,
      slug: product.slug,
      sku: defaultVariant.sku,
      nameEn: cleanDisplayTitle(product.nameEn),
      nameHi: product.nameHi,
      variantLabel: defaultVariant.variantLabel,
      frameColorEn: defaultVariant.frameColorEn,
      frameColorHi: defaultVariant.frameColorHi,
      lensColorEn: defaultVariant.lensColorEn,
      lensColorHi: defaultVariant.lensColorHi,
      frameHex: defaultVariant.frameHex,
      lensHex: defaultVariant.lensHex,
      frameType: product.frameType,
      unitPrice: price,
      unitMrp: mrp,
      maxStock: defaultVariant.availableStock,
    });
    router.push(`/${locale}/checkout?mode=buy-now`);
  };

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 hover:shadow-md">
      <div className="relative aspect-square w-full overflow-hidden bg-slate-50">
        <Link
          href={`/${locale}/products/${product.slug}`}
          className="block h-full w-full"
        >
          {defaultVariant?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={defaultVariant.imageUrl}
              alt={name}
              className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center p-4">
              <SunglassesArtwork
                frameType={product.frameType}
                frameHex={defaultVariant?.frameHex ?? "#1f2937"}
                lensHex={defaultVariant?.lensHex ?? "#374151"}
                className="h-full w-full transition duration-200 group-hover:scale-105"
              />
            </div>
          )}
        </Link>
        <button
          type="button"
          disabled={authLoading || wishlistLoading || wishlistPending}
          onClick={handleWishlistToggle}
          aria-label={
            isWishlisted
              ? messages.reviews.savedInWishlist
              : messages.reviews.saveToWishlist
          }
          aria-pressed={isWishlisted}
          className={`absolute right-2 top-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 shadow transition hover:scale-105 disabled:cursor-wait disabled:opacity-60 ${
            isWishlisted ? "text-rose-600" : "text-slate-700"
          }`}
        >
          <Heart
            className="h-5 w-5"
            fill={isWishlisted ? "currentColor" : "none"}
          />
        </button>
        {(wishlistLoadFailed || wishlistSaveFailed) && (
          <p
            role="alert"
            className="absolute bottom-2 left-2 right-2 rounded-lg bg-rose-600/95 px-2 py-1 text-center text-[10px] font-semibold text-white"
          >
            {wishlistSaveFailed
              ? messages.reviews.wishlistSaveFailed
              : messages.reviews.wishlistLoadFailed}
          </p>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <Link href={`/${locale}/products/${product.slug}`} className="block">
          <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-5 text-slate-900 sm:text-base">
            {name}
          </h3>

          <div className="mt-1 flex min-h-6 flex-nowrap items-baseline gap-2">
            <span className="shrink-0 whitespace-nowrap text-base font-bold text-slate-900">
              {formatINR(price, locale)}
            </span>
            {mrp > price && (
              <span className="shrink-0 whitespace-nowrap text-xs text-slate-400 line-through">
                {formatINR(mrp, locale)}
              </span>
            )}
          </div>
        </Link>

        <button
          type="button"
          disabled={!inStock}
          onClick={handleBuyNow}
          className="mt-auto inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
        >
          {inStock ? messages.product.buyNow : messages.product.outOfStock}
        </button>
      </div>
    </div>
  );
}
