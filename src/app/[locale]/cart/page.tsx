"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2, X } from "lucide-react";
import { QuoteSummary } from "@/components/QuoteSummary";
import { SunglassesArtwork } from "@/components/SunglassesArtwork";
import { useCart } from "@/lib/cart-context";
import type { QuoteResult } from "@/lib/checkout/money";
import {
  formatINR,
  formatTemplate,
  getMessages,
  normalizeLocale,
  pickLocalized,
} from "@/lib/i18n";

export default function CartPage() {
  const {
    items,
    couponCode,
    totalItems,
    hydrated,
    updateQty,
    removeItem,
    setCouponCode,
    clearCart,
  } = useCart();

  // Derive locale from pathname safely
  const [locale, setLocale] = useState<"en" | "hi">("en");
  useEffect(() => {
    setLocale(normalizeLocale(window.location.pathname.split("/")[1]));
  }, []);
  const messages = getMessages(locale);

  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [previewPrepaid, setPreviewPrepaid] = useState(true);
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);

  useEffect(() => {
    if (!hydrated || items.length === 0) {
      setQuote(null);
      return;
    }

    let cancelled = false;
    setLoadingQuote(true);

    fetch("/api/v1/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map((i) => ({
          productVariantId: i.productVariantId,
          quantity: i.quantity,
        })),
        paymentMethod: previewPrepaid ? "prepaid" : "cod",
        couponCode,
        locale,
        shippingState: "Maharashtra",
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          if (data?.error?.code === "COUPON_INVALID" && couponCode) {
            setCouponError(data.error.message);
            setCouponCode(null);
          }
          setQuote(null);
        } else {
          setQuote(data.quote);
          setCouponError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setQuote(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingQuote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [items, couponCode, previewPrepaid, hydrated, setCouponCode]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponError(null);

    const res = await fetch("/api/v1/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map((i) => ({
          productVariantId: i.productVariantId,
          quantity: i.quantity,
        })),
        paymentMethod: previewPrepaid ? "prepaid" : "cod",
        couponCode: code,
        shippingState: "Maharashtra",
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      setCouponError(data?.error?.message ?? "Invalid coupon code.");
      return;
    }

    setCouponCode(code);
    setCouponInput("");
    setQuote(data.quote);
  };

  if (!hydrated) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        {messages.cart.loadingQuote}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-slate-300" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          {messages.cart.emptyTitle}
        </h1>
        <p className="mt-2 text-sm text-slate-500">{messages.cart.emptyBody}</p>
        <Link
          href={`/${locale}/products`}
          className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white hover:bg-slate-800"
        >
          {messages.cart.browse}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            {messages.cart.title}
          </h1>
          <span className="text-sm font-medium text-slate-500">
            {formatTemplate(messages.cart.itemsCount, { count: totalItems })}
          </span>
        </div>

        <button
          type="button"
          onClick={clearCart}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{messages.cart.clearCart}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Items */}
        <div className="space-y-3 lg:col-span-2">
          {items.map((item) => {
            const name = pickLocalized(locale, item.nameEn, item.nameHi);
            const atMax = item.quantity >= Math.min(100, item.maxStock);
            return (
              <div
                key={item.productVariantId}
                className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:gap-4 sm:p-4"
              >
                <Link
                  href={`/${locale}/products/${item.slug}`}
                  className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-slate-100 p-2 sm:h-28 sm:w-28"
                >
                  <SunglassesArtwork
                    frameType={item.frameType}
                    frameHex={item.frameHex}
                    lensHex={item.lensHex}
                  />
                </Link>

                <div className="flex flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/${locale}/products/${item.slug}`}
                        className="text-sm font-bold text-slate-900 hover:underline sm:text-base"
                      >
                        {name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {item.variantLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.productVariantId)}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={messages.cart.remove}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                    <div className="inline-flex items-center rounded-xl border border-slate-300 bg-slate-50">
                      <button
                        type="button"
                        onClick={() =>
                          updateQty(item.productVariantId, item.quantity - 1)
                        }
                        className="inline-flex h-9 w-9 items-center justify-center text-slate-700 hover:text-slate-950"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-bold text-slate-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={atMax}
                        onClick={() =>
                          updateQty(item.productVariantId, item.quantity + 1)
                        }
                        className="inline-flex h-9 w-9 items-center justify-center text-slate-700 hover:text-slate-950 disabled:opacity-30"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-base font-bold text-slate-900">
                        {formatINR(item.unitPrice * item.quantity, locale)}
                      </p>
                      {atMax && (
                        <p className="text-[11px] text-amber-700">
                          {messages.cart.maxQtyReached}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Coupon + Live GST Summary */}
        <div className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          {/* Coupon */}
          <div>
            {couponCode ? (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5" />
                  {formatTemplate(messages.cart.couponApplied, {
                    code: couponCode,
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => setCouponCode(null)}
                  className="inline-flex items-center gap-1 text-emerald-900 hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  {messages.cart.removeCoupon}
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder={messages.cart.couponPlaceholder}
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase text-slate-900 placeholder:normal-case"
                />
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800"
                >
                  {messages.cart.applyCoupon}
                </button>
              </form>
            )}
            {couponError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">
                {couponError}
              </p>
            )}
            <p className="mt-1.5 text-[11px] text-slate-500">
              {messages.cart.couponHint}
            </p>
          </div>

          {/* Prepaid Toggle Preview */}
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={previewPrepaid}
              onChange={(e) => setPreviewPrepaid(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>{messages.cart.prepaidToggleLabel}</span>
          </label>

          {/* GST Quote */}
          <div className="border-t border-slate-100 pt-4">
            {loadingQuote && !quote ? (
              <p className="text-xs text-slate-500">
                {messages.cart.loadingQuote}
              </p>
            ) : quote ? (
              <QuoteSummary quote={quote} locale={locale} messages={messages} />
            ) : null}
          </div>

          <Link
            href={`/${locale}/checkout`}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
          >
            <span>{messages.cart.proceedCheckout}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>

          <Link
            href={`/${locale}/products`}
            className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {messages.cart.continueShopping}
          </Link>
        </div>
      </div>
    </div>
  );
}
