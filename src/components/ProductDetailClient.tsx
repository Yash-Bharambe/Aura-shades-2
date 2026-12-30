"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Heart,
  MapPin,
  ZoomIn,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
} from "lucide-react";
import { SunglassesArtwork } from "@/components/SunglassesArtwork";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import {
  getProductDisplayName,
  getVariantImages,
} from "@/lib/product-presentation";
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

export function ProductDetailClient({ product, locale, messages }: Props) {
  const router = useRouter();
  const { addItem } = useCart();
  const { customer } = useAuth();
  const [wishlisted, setWishlisted] = useState<string[]>([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const initialVariant =
    product.variants.find((v) => v.isAvailable && v.availableStock > 0) ??
    product.variants[0];

  const [selectedId, setSelectedId] = useState(
    initialVariant.productVariantId
  );
  const [justAdded, setJustAdded] = useState(false);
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
  const galleryImages = getVariantImages(variant);
  const activeGalleryImage =
    galleryImages[galleryIndex] ?? galleryImages[0] ?? null;
  const activeGalleryIndex = activeGalleryImage
    ? galleryImages.indexOf(activeGalleryImage)
    : 0;
  const name = getProductDisplayName(product, variant, locale);

  const price = variant.priceOverride ?? product.price;
  const mrp = variant.mrpOverride ?? product.mrp;
  const off = discountPercent(mrp, price);
  const available = variant.isAvailable && variant.availableStock > 0;

  const description = pickLocalized(
    locale,
    product.descriptionEn,
    product.descriptionHi
  );

  useEffect(() => {
    setGalleryIndex(0);
  }, [variant.productVariantId]);

  useEffect(() => {
    if (!zoomOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [zoomOpen]);

  const galleryPositionLabel =
    galleryImages.length > 1
      ? formatTemplate(messages.product.galleryImage, {
          current: activeGalleryIndex + 1,
          total: galleryImages.length,
        })
      : "";
  const lensBadge = product.polarized
    ? messages.product.polarizedBadge
    : /uv\s*400/i.test(product.lensStyle)
      ? messages.product.uv400Badge
      : formatTemplate(messages.product.lensBadge, {
          style: product.lensStyle,
        });

  const renderGalleryImage = (
    className: string,
    imageFit = "object-cover"
  ) =>
    activeGalleryImage ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={activeGalleryImage.imageUrl}
        alt={activeGalleryImage.altText?.trim() || name}
        className={`${className} ${imageFit}`}
      />
    ) : (
      <div className={`${className} flex items-center justify-center p-5 sm:p-8`}>
        <SunglassesArtwork
          frameType={product.frameType}
          frameHex={variant.frameHex}
          lensHex={variant.lensHex}
          className="h-full w-full"
        />
      </div>
    );

  const buildCartPayload = () => ({
    productVariantId: variant.productVariantId,
    productId: product.productId,
    slug: product.slug,
    sku: variant.sku,
    nameEn: getProductDisplayName(product, variant, "en"),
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
    if (!available) return;
    addItem(buildCartPayload(), 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  const handleBuyNow = () => {
    if (!available) return;
    addItem(buildCartPayload(), 1);
    router.push(`/${locale}/cart`);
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
          <div
            className="relative aspect-square overflow-hidden rounded-2xl border border-[#e5d9cc] bg-[#f2ede5]"
            onTouchStart={(event) => {
              touchStartX.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const startX = touchStartX.current;
              touchStartX.current = null;
              if (startX === null || galleryImages.length < 2) return;
              const deltaX = startX - (event.changedTouches[0]?.clientX ?? startX);
              if (Math.abs(deltaX) > 40) {
                setGalleryIndex(
                  (current) =>
                    (current + (deltaX > 0 ? 1 : -1) + galleryImages.length) %
                    galleryImages.length
                );
              }
            }}
          >
            {renderGalleryImage("h-full w-full object-cover")}
            {galleryImages.length > 1 && (
              <span className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-slate-700 shadow-sm">
                {galleryPositionLabel}
              </span>
            )}
            <span className="absolute left-3 bottom-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm">
              {lensBadge}
            </span>
            {galleryImages.length > 1 && (
              <div
                role="group"
                className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-slate-900/55 px-2.5 py-2"
                aria-label={messages.product.galleryViews}
              >
                {galleryImages.map((image, index) => (
                  <button
                    key={image.imageId}
                    type="button"
                    onClick={() => setGalleryIndex(index)}
                    aria-label={formatTemplate(
                      messages.product.selectGalleryImage,
                      {
                        position: index + 1,
                        alt: image.altText?.trim() || name,
                      }
                    )}
                    aria-pressed={activeGalleryIndex === index}
                    className={`h-2 rounded-full transition-all ${
                      activeGalleryIndex === index
                        ? "w-5 bg-white"
                        : "w-2 bg-white/60 hover:bg-white"
                    }`}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={messages.product.zoomImage}
              className="absolute right-3 bottom-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-sm transition hover:bg-white"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <p className="sr-only" aria-live="polite">
            {galleryImages.length > 1 ? galleryPositionLabel : ""}
          </p>

          {product.variants.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {product.variants.map((item) => {
                const isSelected = item.productVariantId === variant.productVariantId;
                const itemImage = getVariantImages(item)[0];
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
                    {itemImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={itemImage.imageUrl}
                        alt={itemImage.altText ?? ""}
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
                {messages.enums.size[variant.size ?? product.size]}{" "}
                {messages.enums.gender[product.gender]}
              </p>
              <h1 className="mt-2 text-2xl font-bold leading-tight text-slate-900 sm:text-3xl">
                {name}
              </h1>
              <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
                {variant.modelNum && (
                  <span>
                    {messages.product.model}: {variant.modelNum}
                  </span>
                )}
                <span>
                  {messages.product.sku}: {variant.sku}
                </span>
              </p>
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
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                {messages.trust.prepaid}
              </span>
              <span className="rounded-md bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-800">
                {messages.trust.cod}
              </span>
            </div>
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

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3 text-xs text-slate-700">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 shrink-0 text-slate-900" />
              <span>{messages.trust.cod}</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-slate-900" />
              <span>{messages.trust.returns}</span>
            </div>
          </div>

          <details className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-bold text-slate-900">
              {messages.product.specsTitle}
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">
              {description}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-y-2.5 text-xs sm:text-sm">
              <dt className="text-slate-500">{messages.product.size}</dt>
              <dd className="font-medium text-slate-900">
                {messages.enums.size[product.size]}
              </dd>
              <dt className="text-slate-500">{messages.product.material}</dt>
              <dd className="font-medium text-slate-900">{product.material}</dd>
              <dt className="text-slate-500">{messages.product.lensStyle}</dt>
              <dd className="font-medium text-slate-900">{product.lensStyle}</dd>
              <dt className="text-slate-500">{messages.product.rimType}</dt>
              <dd className="font-medium text-slate-900">{product.rimType}</dd>
              <dt className="text-slate-500">{messages.product.hsn}</dt>
              <dd className="font-medium text-slate-900">{product.hsnCode}</dd>
              <dt className="text-slate-500">{messages.product.gstRate}</dt>
              <dd className="font-medium text-slate-900">{product.gstRate}%</dd>
            </dl>
          </details>
        </div>
      </div>

      {zoomOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setZoomOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={messages.product.zoomImage}
            className="relative flex w-full max-w-3xl items-center justify-center rounded-2xl bg-[#f2ede5] p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label={messages.product.closeZoom}
              className="absolute right-5 top-5 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-sm hover:bg-white"
            >
              <X className="h-5 w-5" />
            </button>
            <div
              className="relative aspect-square shrink-0"
              style={{ width: "min(82vh, 100%)" }}
            >
              {renderGalleryImage("h-full w-full rounded-xl", "object-contain")}
            </div>
          </div>
        </div>
      )}

      <div
        role="region"
        aria-label={messages.product.quickPurchase}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="hidden min-w-0 md:block">
            <p className="truncate text-sm font-semibold text-slate-900">
              {name}
            </p>
            <p className="text-base font-bold text-slate-900">
              {formatINR(price, locale)}
            </p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 md:ml-auto md:max-w-[380px]">
            <button
              type="button"
              disabled={!available}
              onClick={handleAddToCart}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              {justAdded ? (
                <>
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{messages.product.addedToCart}</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4 shrink-0" />
                  <span>{messages.product.addToCart}</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!available}
              onClick={handleBuyNow}
              className="inline-flex h-12 items-center justify-center rounded-full bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              {messages.product.buyNow}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
