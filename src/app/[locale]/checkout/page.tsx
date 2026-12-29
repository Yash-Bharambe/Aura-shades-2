"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { QuoteSummary } from "@/components/QuoteSummary";
import { useCart } from "@/lib/cart-context";
import { INDIAN_STATES_AND_UTS } from "@/lib/checkout/constants";
import { formatPaiseINR, type QuoteResult } from "@/lib/checkout/money";
import { formatTemplate, getMessages, normalizeLocale, pickLocalized } from "@/lib/i18n";

type Step = 1 | 2 | 3;

interface MockRazorpayState {
  orderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  amountPaise: number;
}

interface CodOtpState {
  orderId: string;
  orderNumber: string;
  devMockOtp: string;
}

export default function CheckoutPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const router = useRouter();
  const { items, couponCode, hydrated, clearCart } = useCart();

  const [step, setStep] = useState<Step>(1);
  const [address, setAddress] = useState({
    recipient: "",
    mobile: "",
    line1: "",
    line2: "",
    landmark: "",
    city: "",
    state: "Maharashtra",
    pincode: "",
  });
  const [paymentMethod, setPaymentMethod] = useState<"prepaid" | "cod">("prepaid");
  const [onlineMethod, setOnlineMethod] = useState<
    "upi" | "credit_card" | "debit_card"
  >("upi");

  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [etaDays, setEtaDays] = useState("4-6 days");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [mockRazorpay, setMockRazorpay] = useState<MockRazorpayState | null>(null);
  const [codOtp, setCodOtp] = useState<CodOtpState | null>(null);
  const [otpInput, setOtpInput] = useState("");

  useEffect(() => {
    if (!hydrated || items.length === 0) return;

    let cancelled = false;
    fetch("/api/v1/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map((i) => ({
          productVariantId: i.productVariantId,
          quantity: i.quantity,
        })),
        paymentMethod,
        couponCode,
        shippingState: address.state,
        pincode: /^[1-9][0-9]{5}$/.test(address.pincode)
          ? address.pincode
          : undefined,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(data?.error?.message ?? "Could not calculate quote.");
        } else {
          setQuote(data.quote);
          setEtaDays(data.etaDays ?? "4-6 days");
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Could not reach server for quote.");
      });

    return () => {
      cancelled = true;
    };
  }, [items, paymentMethod, couponCode, address.state, address.pincode, hydrated]);

  if (!hydrated) {
    return <p className="text-sm text-slate-500">{messages.cart.loadingQuote}</p>;
  }

  if (items.length === 0 && !mockRazorpay && !codOtp) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="text-xl font-bold text-slate-900">
          {messages.cart.emptyTitle}
        </h1>
        <Link
          href={`/${locale}/products`}
          className="mt-5 inline-flex min-h-[46px] items-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white"
        >
          {messages.cart.browse}
        </Link>
      </div>
    );
  }

  const handleAddressNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.recipient.trim() || address.recipient.trim().length < 2) {
      setError("Enter recipient full name.");
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(address.mobile.trim())) {
      setError("Enter a valid 10-digit Indian mobile number (starts with 6-9).");
      return;
    }
    if (!address.line1.trim() || address.line1.trim().length < 4) {
      setError("Enter house / street address.");
      return;
    }
    if (!address.city.trim()) {
      setError("Enter city / town.");
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(address.pincode.trim())) {
      setError("Enter a valid 6-digit Indian pincode.");
      return;
    }
    setError(null);
    setStep(2);
  };

  const handlePlaceOrder = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/checkout/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({
            productVariantId: i.productVariantId,
            quantity: i.quantity,
          })),
          address,
          paymentMethod,
          onlineMethod,
          couponCode,
          locale,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not place order.");
        return;
      }

      if (paymentMethod === "prepaid" && data.razorpay) {
        setMockRazorpay({
          orderId: data.order.orderId,
          orderNumber: data.order.orderNumber,
          razorpayOrderId: data.razorpay.orderId,
          amountPaise: data.razorpay.amount,
        });
      } else if (paymentMethod === "cod" && data.otpRequired) {
        setCodOtp({
          orderId: data.order.orderId,
          orderNumber: data.order.orderNumber,
          devMockOtp: data.devMockOtp,
        });
      }
    } catch {
      setError("Network error while placing order.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulatePay = async () => {
    if (!mockRazorpay) return;
    setSubmitting(true);
    setError(null);
    try {
      const fakePaymentId = `pay_mock_${Date.now()}`;
      const fakeSig = `sig_mock_${mockRazorpay.razorpayOrderId}_${fakePaymentId}`;
      const res = await fetch(
        `/api/v1/checkout/orders/${mockRazorpay.orderId}/verify-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            razorpayOrderId: mockRazorpay.razorpayOrderId,
            razorpayPaymentId: fakePaymentId,
            razorpaySignature: fakeSig,
            method: onlineMethod,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Payment verification failed.");
        return;
      }

      clearCart();
      router.push(`/${locale}/orders/${mockRazorpay.orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCodOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codOtp) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/checkout/orders/${codOtp.orderId}/confirm-cod`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: otpInput.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Invalid OTP.");
        return;
      }
      clearCart();
      router.push(`/${locale}/orders/${codOtp.orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
        {messages.checkout.title}
      </h1>

      {/* 3-Step Indicator */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1, label: messages.checkout.stepAddress },
          { num: 2, label: messages.checkout.stepPayment },
          { num: 3, label: messages.checkout.stepConfirm },
        ].map((s) => (
          <button
            key={s.num}
            type="button"
            disabled={s.num > step}
            onClick={() => setStep(s.num as Step)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold sm:text-sm ${
              step === s.num
                ? "border-slate-900 bg-slate-900 text-white"
                : step > s.num
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-400"
            }`}
          >
            <span>{s.num}.</span>
            <span>{s.label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Step Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          {step === 1 && (
            <form onSubmit={handleAddressNext} className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                {messages.checkout.addressTitle}
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.recipient} *
                  </span>
                  <input
                    required
                    value={address.recipient}
                    onChange={(e) =>
                      setAddress({ ...address, recipient: e.target.value })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.mobile} *
                  </span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={10}
                    value={address.mobile}
                    onChange={(e) =>
                      setAddress({
                        ...address,
                        mobile: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    placeholder="9876543210"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-slate-700">
                  {messages.checkout.line1} *
                </span>
                <input
                  required
                  value={address.line1}
                  onChange={(e) =>
                    setAddress({ ...address, line1: e.target.value })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.line2}
                  </span>
                  <input
                    value={address.line2}
                    onChange={(e) =>
                      setAddress({ ...address, line2: e.target.value })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.landmark}
                  </span>
                  <input
                    value={address.landmark}
                    onChange={(e) =>
                      setAddress({ ...address, landmark: e.target.value })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.city} *
                  </span>
                  <input
                    required
                    value={address.city}
                    onChange={(e) =>
                      setAddress({ ...address, city: e.target.value })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.state} *
                  </span>
                  <select
                    value={address.state}
                    onChange={(e) =>
                      setAddress({ ...address, state: e.target.value })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    {INDIAN_STATES_AND_UTS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.pincode} *
                  </span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={address.pincode}
                    onChange={(e) =>
                      setAddress({
                        ...address,
                        pincode: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    placeholder="400001"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="min-h-[50px] w-full rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 sm:w-auto"
              >
                {messages.checkout.nextPayment} →
              </button>
            </form>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                {messages.checkout.paymentTitle}
              </h2>

              <label
                className={`block cursor-pointer rounded-2xl border-2 p-4 transition ${
                  paymentMethod === "prepaid"
                    ? "border-slate-900 bg-slate-50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "prepaid"}
                    onChange={() => setPaymentMethod("prepaid")}
                    className="mt-1 h-4 w-4 accent-slate-900"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <Smartphone className="h-4 w-4 text-emerald-600" />
                      <span>{messages.checkout.prepaidTitle}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {messages.checkout.prepaidSub}
                    </p>

                    {paymentMethod === "prepaid" && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {[
                          { id: "upi", label: messages.checkout.upiOption },
                          {
                            id: "credit_card",
                            label: messages.checkout.creditCardOption,
                          },
                          {
                            id: "debit_card",
                            label: messages.checkout.debitCardOption,
                          },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setOnlineMethod(
                                m.id as "upi" | "credit_card" | "debit_card"
                              )
                            }
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                              onlineMethod === m.id
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-300 bg-white text-slate-700"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </label>

              <label
                className={`block cursor-pointer rounded-2xl border-2 p-4 transition ${
                  paymentMethod === "cod"
                    ? "border-slate-900 bg-slate-50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                    className="mt-1 h-4 w-4 accent-slate-900"
                  />
                  <div>
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <Banknote className="h-4 w-4 text-amber-600" />
                      <span>{messages.checkout.codTitle}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {messages.checkout.codSub}
                    </p>
                  </div>
                </div>
              </label>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[48px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700"
                >
                  ← {messages.checkout.back}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[48px] flex-1 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 sm:flex-none"
                >
                  {messages.checkout.nextConfirm} →
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <h2 className="text-lg font-bold text-slate-900">
                {messages.checkout.confirmTitle}
              </h2>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <p className="font-bold text-slate-900">{address.recipient}</p>
                <p className="text-slate-600">
                  {address.line1}
                  {address.line2 ? `, ${address.line2}` : ""}
                  {address.landmark ? ` (${address.landmark})` : ""}
                </p>
                <p className="text-slate-600">
                  {address.city}, {address.state} - {address.pincode}
                </p>
                <p className="mt-1 text-slate-600">+91 {address.mobile}</p>
                <p className="mt-2 text-xs font-semibold text-emerald-700">
                  {formatTemplate(messages.checkout.eta, { eta: etaDays })}
                </p>
              </div>

              <div className="space-y-2">
                {items.map((i) => (
                  <div
                    key={i.productVariantId}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-slate-700">
                      {pickLocalized(locale, i.nameEn, i.nameHi)} ({i.variantLabel}) ×{" "}
                      {i.quantity}
                    </span>
                    <span className="font-semibold text-slate-900">
                      ₹{i.unitPrice * i.quantity}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[48px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700"
                >
                  ← {messages.checkout.back}
                </button>
                <button
                  type="button"
                  disabled={submitting || !quote}
                  onClick={handlePlaceOrder}
                  className="min-h-[50px] flex-1 rounded-xl bg-amber-400 px-6 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  {submitting
                    ? messages.checkout.processing
                    : paymentMethod === "prepaid" && quote
                    ? formatTemplate(messages.checkout.placeOrderPrepaid, {
                        amount: formatPaiseINR(quote.totalAmountPaise, locale),
                      })
                    : messages.checkout.placeOrderCod}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Side Quote Summary */}
        <div className="h-fit rounded-2xl border border-slate-200 bg-white p-5">
          {quote ? (
            <>
              <QuoteSummary
                quote={quote}
                locale={locale}
                messages={messages}
                title={messages.checkout.summaryTitle}
              />
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                <p className="flex items-center gap-1.5 font-medium">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-800" />
                  {quote.gstType === "intra_state"
                    ? messages.checkout.gstIntra
                    : messages.checkout.gstInter}
                </p>
                <p>
                  {formatTemplate(messages.checkout.dispatchFrom, {
                    state: quote.dispatchState,
                  })}
                </p>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500">
              {messages.cart.loadingQuote}
            </p>
          )}
        </div>
      </div>

      {/* Mock Razorpay Modal */}
      {mockRazorpay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-slate-900">
              <CreditCard className="h-5 w-5 text-sky-600" />
              <h3 className="text-lg font-bold">
                {messages.checkout.mockPayTitle}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {messages.checkout.mockPaySub}
            </p>

            <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Order</span>
                <span className="font-bold">{mockRazorpay.orderNumber}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-slate-500">Method</span>
                <span className="font-semibold uppercase">{onlineMethod}</span>
              </div>
              <div className="mt-2 flex justify-between border-t pt-2 text-base font-extrabold">
                <span>Amount</span>
                <span>{formatPaiseINR(mockRazorpay.amountPaise, locale)}</span>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleSimulatePay}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {submitting
                    ? messages.checkout.processing
                    : messages.checkout.mockPaySuccess}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMockRazorpay(null)}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                {messages.checkout.mockPayCancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mock COD OTP Modal */}
      {codOtp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleVerifyCodOtp}
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {messages.checkout.codOtpTitle}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {messages.checkout.codOtpSub}
            </p>

            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-center">
              <span className="text-xs font-semibold text-amber-800">
                DEV OTP ({codOtp.orderNumber})
              </span>
              <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-widest text-slate-900">
                {codOtp.devMockOtp}
              </p>
            </div>

            <input
              type="text"
              required
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
              placeholder={messages.checkout.codOtpPlaceholder}
              className="mt-4 w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-center font-mono text-lg tracking-widest"
            />

            {error && (
              <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting || otpInput.length !== 6}
              className="mt-4 min-h-[48px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting
                ? messages.checkout.processing
                : messages.checkout.codOtpVerify}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
