"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { getMessages, normalizeLocale } from "@/lib/i18n";

export default function LoginPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const router = useRouter();
  const { setCustomer, mergeLocalCart } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Login failed.");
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
        {messages.auth.loginTitle}
      </h1>
      <p className="mt-1 text-sm text-slate-500">{messages.auth.loginSub}</p>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            {messages.auth.identifier}
          </span>
          <input
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com / 9876543210"
            className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            {messages.auth.password}
          </span>
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[48px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? messages.checkout.processing : messages.auth.loginButton}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        {messages.auth.noAccount}{" "}
        <Link
          href={`/${locale}/signup`}
          className="font-semibold text-amber-700 hover:underline"
        >
          {messages.auth.createAccount}
        </Link>
      </p>
    </div>
  );
}
