"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { getMessages, normalizeLocale } from "@/lib/i18n";

export default function SignupPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const router = useRouter();
  const { setCustomer, mergeLocalCart } = useAuth();

  const [form, setForm] = useState({
    name: "",
    mobile: "",
    email: "",
    password: "",
    whatsappOptIn: false,
  });
  const [otpStep, setOtpStep] = useState(false);
  const [devOtp, setDevOtp] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, locale }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Signup failed.");
        return;
      }
      setDevOtp(data.devMockOtp);
      setOtpStep(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/verify-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: form.mobile, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Invalid OTP.");
        return;
      }
      setCustomer(data.customer);
      await mergeLocalCart();
      router.push(`/${locale}/account`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <h1 className="text-2xl font-bold text-slate-900">
        {otpStep ? messages.auth.otpTitle : messages.auth.signupTitle}
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        {otpStep ? messages.auth.otpSub : messages.auth.signupSub}
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {!otpStep ? (
        <form onSubmit={handleSignup} className="mt-5 space-y-4">
          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              {messages.auth.name} *
            </span>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              {messages.auth.mobile} *
            </span>
            <input
              required
              inputMode="numeric"
              maxLength={10}
              value={form.mobile}
              onChange={(e) =>
                setForm({ ...form, mobile: e.target.value.replace(/\D/g, "") })
              }
              placeholder="9876543210"
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              {messages.auth.email} *
            </span>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              {messages.auth.password} (min 8) *
            </span>
            <input
              required
              minLength={8}
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={form.whatsappOptIn}
              onChange={(e) =>
                setForm({ ...form, whatsappOptIn: e.target.checked })
              }
              className="h-4 w-4 accent-emerald-600"
            />
            <span>{messages.auth.whatsappOptIn}</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full rounded-xl bg-amber-400 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
          >
            {submitting
              ? messages.checkout.processing
              : messages.auth.signupButton}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center">
            <span className="text-xs font-semibold text-amber-800">
              DEV MOCK OTP (+91 {form.mobile})
            </span>
            <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-widest text-slate-900">
              {devOtp}
            </p>
          </div>

          <input
            required
            inputMode="numeric"
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
            placeholder={messages.checkout.codOtpPlaceholder}
            className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 text-center font-mono text-lg tracking-widest"
          />

          <button
            type="submit"
            disabled={submitting || otpCode.length !== 6}
            className="min-h-[48px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting
              ? messages.checkout.processing
              : messages.auth.otpVerifyButton}
          </button>
        </form>
      )}

      <p className="mt-5 text-center text-sm text-slate-600">
        {messages.auth.haveAccount}{" "}
        <Link
          href={`/${locale}/login`}
          className="font-semibold text-amber-700 hover:underline"
        >
          {messages.auth.loginButton}
        </Link>
      </p>
    </div>
  );
}
