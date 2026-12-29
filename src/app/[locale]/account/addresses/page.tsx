"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { INDIAN_STATES_AND_UTS } from "@/lib/checkout/constants";
import { getMessages, normalizeLocale } from "@/lib/i18n";
import type { SavedAddressRecord } from "@/lib/repos/users";

export default function AccountAddressesPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const { customer, loading } = useAuth();

  const [addresses, setAddresses] = useState<SavedAddressRecord[]>([]);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    label: "Home",
    recipient: "",
    mobile: "",
    line1: "",
    line2: "",
    city: "",
    state: "Maharashtra",
    pincode: "",
    isDefault: false,
  });

  const load = async () => {
    setFetching(true);
    try {
      const res = await fetch("/api/v1/account/addresses", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAddresses(data.addresses ?? []);
      }
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (customer) load();
    else if (!loading) setFetching(false);
  }, [customer, loading]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not save address.");
      return;
    }
    setForm({
      label: "Home",
      recipient: "",
      mobile: "",
      line1: "",
      line2: "",
      city: "",
      state: "Maharashtra",
      pincode: "",
      isDefault: false,
    });
    await load();
  };

  const handleSetDefault = async (addressId: string) => {
    await fetch(`/api/v1/account/addresses/${addressId}`, { method: "PATCH" });
    await load();
  };

  const handleDelete = async (addressId: string) => {
    await fetch(`/api/v1/account/addresses/${addressId}`, { method: "DELETE" });
    await load();
  };

  if (loading || fetching) {
    return <p className="text-sm text-slate-500">Loading addresses...</p>;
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
    <div className="space-y-6">
      <Link
        href={`/${locale}/account`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{messages.account.title}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {messages.account.addresses}
      </h1>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Saved list */}
        <div className="space-y-3">
          {addresses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              {messages.account.noAddresses}
            </div>
          ) : (
            addresses.map((addr) => (
              <div
                key={addr.addressId}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {addr.label}
                    </span>
                    {addr.isDefault && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        {messages.account.defaultBadge}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(addr.addressId)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={messages.account.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-1 font-medium text-slate-800">
                  {addr.recipient} (+91 {addr.mobile})
                </p>
                <p className="text-slate-600">
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ""}
                </p>
                <p className="text-slate-600">
                  {addr.city}, {addr.state} - {addr.pincode}
                </p>

                {!addr.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr.addressId)}
                    className="mt-3 text-xs font-semibold text-amber-700 hover:underline"
                  >
                    {messages.account.setDefault}
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {/* Add form */}
        <form
          onSubmit={handleSave}
          className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="text-base font-bold text-slate-900">
            {messages.account.addAddress}
          </h2>
          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              placeholder={messages.account.label}
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <input
              required
              placeholder={messages.checkout.recipient}
              value={form.recipient}
              onChange={(e) => setForm({ ...form, recipient: e.target.value })}
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <input
            required
            inputMode="numeric"
            maxLength={10}
            placeholder={messages.checkout.mobile}
            value={form.mobile}
            onChange={(e) =>
              setForm({ ...form, mobile: e.target.value.replace(/\D/g, "") })
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            required
            placeholder={messages.checkout.line1}
            value={form.line1}
            onChange={(e) => setForm({ ...form, line1: e.target.value })}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder={messages.checkout.city}
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <select
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2 text-sm"
            >
              {INDIAN_STATES_AND_UTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              required
              inputMode="numeric"
              maxLength={6}
              placeholder={messages.checkout.pincode}
              value={form.pincode}
              onChange={(e) =>
                setForm({ ...form, pincode: e.target.value.replace(/\D/g, "") })
              }
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="h-4 w-4 accent-slate-900"
            />
            <span>{messages.account.setDefault}</span>
          </label>
          <button
            type="submit"
            className="min-h-[46px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800"
          >
            {messages.account.saveAddress}
          </button>
        </form>
      </div>
    </div>
  );
}
