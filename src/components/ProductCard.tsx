"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { SunglassesArtwork } from "@/components/SunglassesArtwork";
import { useCart } from "@/lib/cart-context";
import {
  discountPercent,
  formatINR,
  formatTemplate,
  type Messages,
} from "@/lib/i18n";
import {
  getProductDisplayName,
  getVariantImages,
} from "@/lib/product-presentation";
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
  const { addItem } = useCart();

  const defaultVariant =
    product.variants.find((v) => v.isAvailable && v.availableStock > 0) ??
    product.variants[0];

  const price = defaultVariant?.priceOverride ?? product.price;
  const mrp = defaultVariant?.mrpOverride ?? product.mrp;
  const productImage = defaultVariant
    ? getVariantImages(defaultVariant)[0]
    : undefined;
  const off = discountPercent(mrp, price);
  const name = cleanDisplayTitle(
    defaultVariant
      ? getProductDisplayName(product, defaultVariant, locale)
      : product.nameEn
  );
  const inStock = Boolean(
    defaultVariant && defaultVariant.isAvailable && defaultVariant.availableStock > 0
  );

  const handleBuyNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!inStock || !defaultVariant) return;
    addItem(
      {
        productVariantId: defaultVariant.productVariantId,
        productId: product.productId,
        slug: product.slug,
        sku: defaultVariant.sku,
        nameEn: cleanDisplayTitle(
          getProductDisplayName(product, defaultVariant, "en")
        ),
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
      },
      1
    );
    router.push(`/${locale}/checkout`);
  };

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 hover:shadow-md">
      <Link
        href={`/${locale}/products/${product.slug}`}
        className="relative block aspect-square w-full overflow-hidden bg-slate-50"
      >
        {off > 0 && (
          <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
            {formatTemplate(messages.product.off, { percent: off })}
          </span>
        )}
        {product.polarized && (
          <span className="absolute right-2.5 top-2.5 z-10 rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-white">
            {messages.product.polarizedBadge}
          </span>
        )}

        {productImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={productImage.imageUrl}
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

      <div className="flex flex-1 flex-col p-3">
        <Link href={`/${locale}/products/${product.slug}`} className="block">
          <h3 className="line-clamp-2 text-sm font-semibold leading-5 text-slate-900 sm:text-base">
            {name}
          </h3>

          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-base font-bold text-slate-900">
              {formatINR(price, locale)}
            </span>
            {mrp > price && (
              <span className="text-xs text-slate-400 line-through">
                {formatINR(mrp, locale)}
              </span>
            )}
          </div>
        </Link>

        <button
          type="button"
          disabled={!inStock}
          onClick={handleBuyNow}
          className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
        >
          {inStock ? messages.product.buyNow : messages.product.outOfStock}
        </button>
      </div>
    </div>
  );
}
