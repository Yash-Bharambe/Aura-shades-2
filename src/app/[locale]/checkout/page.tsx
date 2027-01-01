"use client";

import { useEffect, useMemo, useState } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Tag,
  X,
} from "lucide-react";
import { QuoteSummary } from "@/components/QuoteSummary";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { INDIAN_STATES_AND_UTS } from "@/lib/checkout/constants";
import { formatPaiseINR, type QuoteResult } from "@/lib/checkout/money";
import { formatTemplate, getMessages, normalizeLocale, pickLocalized } from "@/lib/i18n";
import type { SavedAddressRecord } from "@/lib/repos/users";

type Step = 1 | 2 | 3;
type AddressLabelKind = "Home" | "Work" | "Custom";

function getAddressLabelSelection(label: string): {
  kind: AddressLabelKind;
  customLabel: string;
} {
  const normalizedLabel = label.trim();
  if (normalizedLabel === "Work") return { kind: "Work", customLabel: "" };
  if (normalizedLabel && normalizedLabel !== "Home") {
    return { kind: "Custom", customLabel: normalizedLabel };
  }
  return { kind: "Home", customLabel: "" };
}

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

function CheckoutContent() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    items: cartItems,
    buyNowItem,
    couponCode: cartCouponCode,
    setCouponCode,
    hydrated,
    updateBuyNowQty,
    clearBuyNow,
    clearCart,
  } = useCart();
  const { customer } = useAuth();
  const isBuyNowMode = searchParams.get("mode") === "buy-now";
  const items = useMemo(
    () => (isBuyNowMode ? (buyNowItem ? [buyNowItem] : []) : cartItems),
    [isBuyNowMode, buyNowItem, cartItems]
  );
  const couponCode = isBuyNowMode ? null : cartCouponCode;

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
  const [addressLabelKind, setAddressLabelKind] =
    useState<AddressLabelKind>("Home");
  const [customAddressLabel, setCustomAddressLabel] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressRecord[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [addressBookLoading, setAddressBookLoading] = useState(false);
  const [addressBookError, setAddressBookError] = useState(false);
  const [saveAsDefaultAddress, setSaveAsDefaultAddress] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"prepaid" | "cod">("prepaid");
  const [onlineMethod, setOnlineMethod] = useState<
    "upi" | "credit_card" | "debit_card"
  >("upi");

  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [etaDays, setEtaDays] = useState("4-6 days");
  const [error, setError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [mockRazorpay, setMockRazorpay] = useState<MockRazorpayState | null>(null);
  const [codOtp, setCodOtp] = useState<CodOtpState | null>(null);
  const [otpInput, setOtpInput] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!customer) {
      setSavedAddresses([]);
      setSelectedAddressId("");
      setSaveAsDefaultAddress(false);
      return;
    }

    setAddressBookLoading(true);
    setAddressBookError(false);
    fetch("/api/v1/account/addresses", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Address book request failed.");
        const data = await response.json();
        if (cancelled) return;
        const addresses: SavedAddressRecord[] = data.addresses ?? [];
        setSavedAddresses(addresses);
        setSaveAsDefaultAddress(addresses.length === 0);
        const preferred = addresses.find((item) => item.isDefault) ?? addresses[0];
        if (preferred) {
          setSelectedAddressId(preferred.addressId);
          const labelSelection = getAddressLabelSelection(preferred.label);
          setAddressLabelKind(labelSelection.kind);
          setCustomAddressLabel(labelSelection.customLabel);
          setAddress((current) =>
            current.line1.trim()
              ? current
              : {
                  ...current,
                  recipient: preferred.recipient,
                  mobile: preferred.mobile,
                  line1: preferred.line1,
                  line2: preferred.line2 ?? "",
                  landmark: preferred.landmark ?? "",
                  city: preferred.city,
                  state: preferred.state,
                  pincode: preferred.pincode,
                }
          );
        }
      })
      .catch(() => {
        if (!cancelled) setAddressBookError(true);
      })
      .finally(() => {
        if (!cancelled) setAddressBookLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [customer]);

  const selectedAddress = savedAddresses.find(
    (item) => item.addressId === selectedAddressId
  );
  const addressLabel =
    addressLabelKind === "Custom"
      ? customAddressLabel.trim()
      : addressLabelKind;
  const selectedAddressMatches =
    selectedAddress &&
    selectedAddress.label === addressLabel &&
    selectedAddress.recipient === address.recipient &&
    selectedAddress.mobile === address.mobile &&
    selectedAddress.line1 === address.line1 &&
    (selectedAddress.line2 ?? "") === address.line2 &&
    (selectedAddress.landmark ?? "") === address.landmark &&
    selectedAddress.city === address.city &&
    selectedAddress.state === address.state &&
    selectedAddress.pincode === address.pincode;

  useEffect(() => {
    if (!hydrated || items.length === 0) return;

    let cancelled = false;
    setQuote(null);
    setError(null);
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
        locale,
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
          if (data?.error?.code === "COUPON_INVALID" && couponCode) {
            setCouponError(data.error.message);
            setCouponCode(null);
          } else {
            setError(data?.error?.message ?? "Could not calculate quote.");
          }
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
  }, [
    items,
    paymentMethod,
    couponCode,
    address.state,
    address.pincode,
    hydrated,
    locale,
    setCouponCode,
  ]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code || isBuyNowMode) return;

    setApplyingCoupon(true);
    setCouponError(null);
    try {
      const response = await fetch("/api/v1/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({
            productVariantId: item.productVariantId,
            quantity: item.quantity,
          })),
          paymentMethod,
          couponCode: code,
          locale,
          shippingState: address.state,
          pincode: /^[1-9][0-9]{5}$/.test(address.pincode)
            ? address.pincode
            : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setCouponError(data?.error?.message ?? "Invalid coupon code.");
        return;
      }

      setCouponCode(code);
      setCouponInput("");
      setQuote(data.quote);
      setEtaDays(data.etaDays ?? "4-6 days");
      setError(null);
    } catch {
      setCouponError("Could not reach server to validate coupon.");
    } finally {
      setApplyingCoupon(false);
    }
  };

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

  const handleAddressNext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressLabel) {
      setError(messages.account.customLabelRequired);
      return;
    }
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
    if (customer && addressBookLoading) {
      setError(messages.checkout.addressBookLoadFailed);
      return;
    }
    if (customer && addressBookError) {
      setError(messages.checkout.addressBookLoadFailed);
      return;
    }
    setError(null);
    if (customer && !selectedAddressMatches) {
      setSavingAddress(true);
      try {
        const response = await fetch("/api/v1/account/addresses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label: addressLabel,
            ...address,
            isDefault: saveAsDefaultAddress,
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          setError(data?.error?.message ?? messages.checkout.addressBookSaveFailed);
          return;
        }
        const saved: SavedAddressRecord = data.address;
        setSavedAddresses((current) => [
          ...(saved.isDefault
            ? current.map((item) => ({ ...item, isDefault: false }))
            : current),
          saved,
        ]);
        setSelectedAddressId(saved.addressId);
        setSaveAsDefaultAddress(false);
      } catch {
        setError(messages.checkout.addressBookSaveFailed);
        return;
      } finally {
        setSavingAddress(false);
      }
    }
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

      if (isBuyNowMode) clearBuyNow();
      else clearCart();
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
      if (isBuyNowMode) clearBuyNow();
      else clearCart();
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
          { num: 2, label: messages.checkout.stepConfirm },
          { num: 3, label: messages.checkout.stepPayment },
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
        <div
          className={`rounded-2xl border border-slate-200 bg-white p-5 ${
            step === 2 ? "lg:col-span-2" : "lg:col-span-3"
          }`}
        >
          {step === 1 && (
            <form onSubmit={handleAddressNext} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  {messages.checkout.addressTitle}
                </h2>
                <button
                  type="button"
                  disabled={!customer?.name.trim() && !customer?.mobile.trim()}
                  onClick={() => {
                    if (!customer) return;
                    const profileMobile = customer.mobile
                      .replace(/\D/g, "")
                      .slice(-10);
                    setAddress((current) => ({
                      ...current,
                      recipient: customer.name.trim() || current.recipient,
                      mobile: profileMobile || current.mobile,
                    }));
                  }}
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {messages.checkout.useProfileDetails}
                </button>
              </div>
              {(!customer?.name.trim() || !customer?.mobile.trim()) && (
                <p className="text-xs text-slate-500">
                  {messages.checkout.profileDetailsUnavailable}
                </p>
              )}

              {customer && addressBookLoading && (
                <p className="text-xs text-slate-500">
                  {messages.cart.loadingQuote}
                </p>
              )}
              {customer && addressBookError && (
                <p role="alert" className="text-xs text-rose-700">
                  {messages.checkout.addressBookLoadFailed}
                </p>
              )}
              {customer && !addressBookLoading && savedAddresses.length > 0 && (
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.checkout.savedAddresses}
                  </span>
                  <select
                    value={selectedAddressId}
                    onChange={(event) => {
                      const addressId = event.target.value;
                      setSelectedAddressId(addressId);
                      setSaveAsDefaultAddress(false);
                      if (!addressId) {
                        setAddressLabelKind("Home");
                        setCustomAddressLabel("");
                        setAddress((current) => ({
                          ...current,
                          recipient: customer.name,
                          mobile: customer.mobile,
                          line1: "",
                          line2: "",
                          landmark: "",
                          city: "",
                          state: "Maharashtra",
                          pincode: "",
                        }));
                        return;
                      }
                      const selected = savedAddresses.find(
                        (item) => item.addressId === addressId
                      );
                      if (selected) {
                        const labelSelection = getAddressLabelSelection(
                          selected.label
                        );
                        setAddressLabelKind(labelSelection.kind);
                        setCustomAddressLabel(labelSelection.customLabel);
                        setAddress({
                          recipient: selected.recipient,
                          mobile: selected.mobile,
                          line1: selected.line1,
                          line2: selected.line2 ?? "",
                          landmark: selected.landmark ?? "",
                          city: selected.city,
                          state: selected.state,
                          pincode: selected.pincode,
                        });
                      }
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">{messages.checkout.enterNewAddress}</option>
                    {savedAddresses.map((item) => (
                      <option key={item.addressId} value={item.addressId}>
                        {item.label} — {item.recipient}, {item.city}
                        {item.isDefault ? ` (${messages.account.defaultBadge})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {messages.account.addressLabel}
                  </span>
                  <select
                    value={addressLabelKind}
                    onChange={(event) => {
                      const labelKind = event.target.value;
                      if (
                        labelKind === "Home" ||
                        labelKind === "Work" ||
                        labelKind === "Custom"
                      ) {
                        setAddressLabelKind(labelKind);
                        if (labelKind !== "Custom") {
                          setCustomAddressLabel("");
                        }
                      }
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="Home">{messages.account.labelHome}</option>
                    <option value="Work">{messages.account.labelWork}</option>
                    <option value="Custom">{messages.account.labelCustom}</option>
                  </select>
                </label>
                {addressLabelKind === "Custom" && (
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-700">
                      {messages.account.labelCustom}
                    </span>
                    <input
                      required
                      value={customAddressLabel}
                      onChange={(event) =>
                        setCustomAddressLabel(event.target.value)
                      }
                      placeholder={messages.account.customLabelPlaceholder}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                  </label>
                )}
              </div>
              {customer &&
                !addressBookLoading &&
                !addressBookError &&
                !selectedAddressMatches && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={saveAsDefaultAddress}
                      onChange={(event) =>
                        setSaveAsDefaultAddress(event.target.checked)
                      }
                      className="h-4 w-4 accent-slate-900"
                    />
                    <span>{messages.checkout.saveAsDefaultAddress}</span>
                  </label>
                )}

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
                disabled={savingAddress || addressBookLoading}
                className="min-h-[50px] w-full rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50 sm:w-auto"
              >
                {savingAddress
                  ? messages.checkout.processing
                  : messages.checkout.nextConfirm}{" "}
                →
              </button>
            </form>
          )}

          {step === 3 && (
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
                    : paymentMethod === "prepaid"
                      ? quote
                        ? formatTemplate(messages.checkout.placeOrderPrepaid, {
                            amount: formatPaiseINR(
                              quote.totalAmountPaise,
                              locale
                            ),
                          })
                        : messages.cart.loadingQuote
                      : messages.checkout.placeOrderCod}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h2 className="text-lg font-bold text-slate-900">
                {messages.checkout.confirmTitle}
              </h2>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <p className="font-bold text-slate-900">{address.recipient}</p>
                <p className="text-slate-600">+91 {address.mobile}</p>
                <p className="text-slate-600">
                  {address.line1}
                  {address.line2 ? `, ${address.line2}` : ""}
                  {address.landmark ? ` (${address.landmark})` : ""}
                </p>
                <p className="text-slate-600">
                  {address.city}, {address.state} - {address.pincode}
                </p>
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
                  onClick={() => setStep(1)}
                  className="min-h-[48px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700"
                >
                  ← {messages.checkout.back}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[50px] flex-1 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  {messages.checkout.nextPayment} →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Side Quote Summary */}
        {step === 2 && (
          <div className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          {isBuyNowMode && buyNowItem && (
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {pickLocalized(locale, buyNowItem.nameEn, buyNowItem.nameHi)}
                </p>
                <p className="text-xs text-slate-500">
                  {buyNowItem.variantLabel} · ₹{buyNowItem.unitPrice}
                </p>
              </div>
              <div className="inline-flex shrink-0 items-center rounded-lg border border-slate-300">
                <button
                  type="button"
                  disabled={buyNowItem.quantity <= 1}
                  onClick={() => updateBuyNowQty(buyNowItem.quantity - 1)}
                  aria-label={messages.checkout.decreaseQuantity}
                  className="inline-flex h-9 w-9 items-center justify-center text-slate-700 disabled:opacity-30"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-7 text-center text-sm font-bold text-slate-900">
                  {buyNowItem.quantity}
                </span>
                <button
                  type="button"
                  disabled={
                    buyNowItem.quantity >=
                    Math.min(100, buyNowItem.maxStock)
                  }
                  onClick={() => updateBuyNowQty(buyNowItem.quantity + 1)}
                  aria-label={messages.checkout.increaseQuantity}
                  className="inline-flex h-9 w-9 items-center justify-center text-slate-700 disabled:opacity-30"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          {!isBuyNowMode && (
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
                    onClick={() => {
                      setCouponCode(null);
                      setCouponError(null);
                    }}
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
                    onChange={(event) => setCouponInput(event.target.value)}
                    placeholder={messages.cart.couponPlaceholder}
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase text-slate-900 placeholder:normal-case"
                  />
                  <button
                    type="submit"
                    disabled={applyingCoupon}
                    className="min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {messages.cart.applyCoupon}
                  </button>
                </form>
              )}
              {couponError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                  {couponError}
                </p>
              )}
              <p className="mt-1.5 text-[11px] text-slate-500">
                {messages.cart.couponHint}
              </p>
            </div>
          )}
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
        )}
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

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className="min-h-32 rounded-2xl border border-slate-200 bg-white"
        />
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
