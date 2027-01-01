"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Heart,
  MapPin,
  ShoppingBag,
  Star,
} from "lucide-react";
import { SunglassesArtwork } from "@/components/SunglassesArtwork";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import {
  discountPercent,
  formatINR,
  formatTemplate,
  pickLocalized,
  type Messages,
} from "@/lib/i18n";
import type { Locale, Product } from "@/lib/types";

interface Props {
  product: Product;
  locale: Locale;
  messages: Messages;
}

function getProductDetailValue(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed && trimmed.toLowerCase() !== "n/a" ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

export function ProductDetailClient({ product, locale, messages }: Props) {
  const router = useRouter();
  const { addItem, items, hydrated, startBuyNow } = useCart();
  const { customer } = useAuth();
  const [wishlisted, setWishlisted] = useState<string[]>([]);

  const initialVariant =
    product.variants.find((v) => v.isAvailable && v.availableStock > 0) ??
    product.variants[0];

  const [selectedId, setSelectedId] = useState(
    initialVariant.productVariantId
  );
  const [pincode, setPincode] = useState("");
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [deliveryCheck, setDeliveryCheck] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!customer) {
      setWishlisted([]);
      return;
    }
    fetch("/api/v1/wishlist", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { variantIds: [] }))
      .then((d) => setWishlisted(d.variantIds ?? []))
      .catch(() => {});
  }, [customer]);

  const variant =
    product.variants.find((v) => v.productVariantId === selectedId) ??
    initialVariant;

  const price = variant.priceOverride ?? product.price;
  const mrp = variant.mrpOverride ?? product.mrp;
  const off = discountPercent(mrp, price);
  const available = variant.isAvailable && variant.availableStock > 0;
  const alreadyInCart = items.some(
    (item) => item.productVariantId === variant.productVariantId
  );

  const name = pickLocalized(locale, product.nameEn, product.nameHi);
  const description = pickLocalized(
    locale,
    product.descriptionEn,
    product.descriptionHi
  );
  const frameType = getProductDetailValue(product.frameType);
  const gender = getProductDetailValue(product.gender);
  const gstRate = getProductDetailValue(product.gstRate);
  const details = [
    { label: messages.product.brand, value: getProductDetailValue(product.brand) },
    {
      label: messages.product.frameType,
      value: getProductDetailValue(
        frameType
          ? messages.enums.frame_type[product.frameType] ?? frameType
          : null
      ),
    },
    {
      label: messages.product.gender,
      value: getProductDetailValue(
        gender ? messages.enums.gender[product.gender] ?? gender : null
      ),
    },
    { label: messages.product.material, value: getProductDetailValue(product.material) },
    { label: messages.product.lensStyle, value: getProductDetailValue(product.lensStyle) },
    { label: messages.product.rimType, value: getProductDetailValue(product.rimType) },
    { label: messages.product.sku, value: getProductDetailValue(variant.sku) },
    {
      label: messages.product.frameColour,
      value: getProductDetailValue(
        pickLocalized(locale, variant.frameColorEn, variant.frameColorHi)
      ),
    },
    {
      label: messages.product.lensColour,
      value: getProductDetailValue(
        pickLocalized(locale, variant.lensColorEn, variant.lensColorHi)
      ),
    },
    {
      label: messages.product.modelNumber,
      value: getProductDetailValue(variant.modelNum),
    },
    {
      label: messages.product.polarizedBadge,
      value: getProductDetailValue(
        typeof product.polarized === "boolean"
          ? product.polarized
            ? messages.product.yes
            : messages.product.no
          : product.polarized
      ),
    },
    { label: messages.product.hsn, value: getProductDetailValue(product.hsnCode) },
    {
      label: messages.product.gstRate,
      value: gstRate ? `${gstRate}%` : null,
    },
  ].filter((detail): detail is { label: string; value: string } => detail.value !== null);
  const productDescription = getProductDetailValue(description);

  const buildCartPayload = () => ({
    productVariantId: variant.productVariantId,
    productId: product.productId,
    slug: product.slug,
    sku: variant.sku,
    nameEn: product.nameEn,
    nameHi: product.nameHi,
    variantLabel: variant.variantLabel,
    frameColorEn: variant.frameColorEn,
    frameColorHi: variant.frameColorHi,
    lensColorEn: variant.lensColorEn,
    lensColorHi: variant.lensColorHi,
    frameHex: variant.frameHex,
    lensHex: variant.lensHex,
    frameType: product.frameType,
    unitPrice: price,
    unitMrp: mrp,
    maxStock: variant.availableStock,
  });

  const handleAddToCart = () => {
    if (alreadyInCart) {
      router.push(`/${locale}/cart`);
      return;
    }
    if (!available || !hydrated) return;
    addItem(buildCartPayload(), 1);
  };

  const handleBuyNow = () => {
    if (!available) return;
    startBuyNow(buildCartPayload(), 1);
    router.push(`/${locale}/checkout?mode=buy-now`);
  };

  const handleCheckDelivery = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(code)) {
      setDeliveryCheck({
        ok: false,
        message: messages.product.invalidPincode,
      });
      return;
    }

    setCheckingDelivery(true);
    setDeliveryCheck(null);
    try {
      const response = await fetch("/api/v1/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ productVariantId: variant.productVariantId, quantity: 1 }],
          paymentMethod: "prepaid",
          pincode: code,
          locale,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setDeliveryCheck({
          ok: false,
          message: data?.error?.message ?? messages.product.deliveryCheckFailed,
        });
        return;
      }

      setDeliveryCheck({
        ok: true,
        message: formatTemplate(messages.checkout.eta, {
          eta: data.etaDays,
        }),
      });
    } catch {
      setDeliveryCheck({
        ok: false,
        message: messages.product.deliveryCheckFailed,
      });
    } finally {
      setCheckingDelivery(false);
    }
  };

  const isSaved = wishlisted.includes(variant.productVariantId);
  const handleToggleWishlist = async () => {
    if (!customer) {
      router.push(`/${locale}/login`);
      return;
    }
    const method = isSaved ? "DELETE" : "PUT";
    const res = await fetch(`/api/v1/wishlist/${variant.productVariantId}`, {
      method,
    });
    if (res.ok) {
      setWishlisted((prev) =>
        isSaved
          ? prev.filter((id) => id !== variant.productVariantId)
          : [...prev, variant.productVariantId]
      );
    }
  };

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-10">
        <div>
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-[#e5d9cc] bg-[#f2ede5]">
            {variant.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={variant.imageUrl}
                alt={name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-5 sm:p-8">
                <SunglassesArtwork
                  frameType={product.frameType}
                  frameHex={variant.frameHex}
                  lensHex={variant.lensHex}
                  className="h-full w-full"
                />
              </div>
            )}
            {product.polarized && (
              <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm">
                {messages.product.polarizedBadge}
              </span>
            )}
          </div>

          {product.variants.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {product.variants.map((item) => {
                const isSelected = item.productVariantId === variant.productVariantId;
                return (
                  <button
                    key={item.productVariantId}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.productVariantId);
                      setDeliveryCheck(null);
                    }}
                    aria-label={`${messages.product.selectVariant}: ${item.variantLabel}`}
                    aria-pressed={isSelected}
                    className={`h-[68px] w-[68px] shrink-0 overflow-hidden rounded-xl border-2 bg-[#f2ede5] p-1 transition ${
                      isSelected
                        ? "border-slate-900"
                        : "border-transparent hover:border-slate-300"
                    } ${!item.isAvailable || item.availableStock <= 0 ? "opacity-50" : ""}`}
                  >
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="h-full w-full rounded-lg object-cover"
                      />
                    ) : (
                      <SunglassesArtwork
                        frameType={product.frameType}
                        frameHex={item.frameHex}
                        lensHex={item.lensHex}
                        className="h-full w-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {messages.enums.frame_type[product.frameType]} · {product.lensStyle} ·{" "}
                {messages.enums.size[product.size]}{" "}
                {messages.enums.gender[product.gender]}
              </p>
              <h1 className="mt-2 text-2xl font-bold leading-tight text-slate-900 sm:text-3xl">
                {name}
              </h1>
            </div>
            <button
              type="button"
              onClick={handleToggleWishlist}
              aria-label={
                isSaved
                  ? messages.reviews.savedInWishlist
                  : messages.reviews.saveToWishlist
              }
              aria-pressed={isSaved}
              className={`mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition ${
                isSaved
                  ? "border-rose-300 bg-rose-50 text-rose-600"
                  : "border-slate-300 bg-white text-slate-700 hover:border-slate-500"
              }`}
            >
              <Heart className={`h-5 w-5 ${isSaved ? "fill-current" : ""}`} />
            </button>
          </div>

          {product.ratingSummary.reviewCount > 0 && (
            <div className="mt-2 flex items-center gap-1.5 text-sm">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              <span className="font-semibold text-slate-800">
                {product.ratingSummary.avgRating.toFixed(1)}
              </span>
              <span className="text-slate-500">
                ({formatTemplate(messages.product.reviews, {
                  count: product.ratingSummary.reviewCount,
                })})
              </span>
            </div>
          )}

          <div className="mt-4 rounded-2xl border border-[#e5d9cc] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-extrabold text-slate-900">
                {formatINR(price, locale)}
              </span>
              {mrp > price && (
                <span className="text-sm text-slate-500 line-through">
                  {formatINR(mrp, locale)}
                </span>
              )}
              {off > 0 && (
                <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">
                  {formatTemplate(messages.product.off, { percent: off })}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {messages.product.inclGst}
            </p>
          </div>

          <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MapPin className="h-4 w-4" />
              <span>{messages.product.checkDelivery}</span>
            </div>
            <form onSubmit={handleCheckDelivery} className="mt-3 flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
                value={pincode}
                onChange={(event) => setPincode(event.target.value.replace(/\D/g, ""))}
                placeholder={messages.checkout.pincode}
                aria-label={messages.checkout.pincode}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-500"
              />
              <button
                type="submit"
                disabled={checkingDelivery}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
              >
                {checkingDelivery
                  ? messages.checkout.processing
                  : messages.product.check}
              </button>
            </form>
            {deliveryCheck && (
              <p
                role="status"
                className={`mt-2 text-xs ${
                  deliveryCheck.ok ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {deliveryCheck.message}
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2 text-xs">
            {!available ? (
              <span className="font-semibold text-rose-700">
                {messages.product.outOfStock}
              </span>
            ) : variant.availableStock <= 5 ? (
              <span className="font-semibold text-amber-800">
                {formatTemplate(messages.product.lowStock, {
                  count: variant.availableStock,
                })}
              </span>
            ) : (
              <span className="font-semibold text-emerald-700">
                {formatTemplate(messages.product.inStock, {
                  count: variant.availableStock,
                })}
              </span>
            )}
            <span className="text-slate-300">•</span>
            <span className="text-slate-600">{variant.variantLabel}</span>
          </div>

          <details className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-bold text-slate-900">
              {messages.product.specsTitle}
            </summary>
            {productDescription && (
              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                {productDescription}
              </p>
            )}
            {details.length > 0 && (
              <dl className="mt-4 grid grid-cols-2 gap-y-2.5 text-xs sm:text-sm">
                {details.map((detail) => (
                  <div key={detail.label} className="contents">
                    <dt className="text-slate-500">{detail.label}</dt>
                    <dd className="font-medium text-slate-900">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </details>
        </div>
      </div>

      <div
        role="region"
        aria-label={messages.product.quickPurchase}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white px-4 shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 py-3">
          <div className="hidden min-w-0 md:block">
            <p className="truncate text-sm font-semibold text-slate-900">
              {name}
            </p>
            <p className="text-base font-bold text-slate-900">
              {formatINR(price, locale)}
            </p>
          </div>
          <div className="flex w-full items-center justify-center gap-2 md:ml-auto md:max-w-[380px]">
            <button
              type="button"
              disabled={
                (!alreadyInCart && !available) ||
                (!alreadyInCart && !hydrated)
              }
              onClick={handleAddToCart}
              className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>
                {alreadyInCart
                  ? messages.product.viewCart
                  : messages.product.addToCart}
              </span>
            </button>
            <button
              type="button"
              disabled={!available}
              onClick={handleBuyNow}
              className="inline-flex h-12 min-w-0 flex-1 items-center justify-center rounded-full bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              {messages.product.buyNow}
            </button>
          </div>
        </div>
        <div aria-hidden="true" className="h-[env(safe-area-inset-bottom)]" />
      </div>
    </>
  );
}
