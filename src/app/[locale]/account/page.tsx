"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Heart, LogOut, MapPin, Package } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { formatTemplate, getMessages, normalizeLocale } from "@/lib/i18n";

export default function AccountPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const router = useRouter();
  const { customer, loading, logout } = useAuth();

  if (loading) {
    return <p className="text-sm text-slate-500">Loading...</p>;
  }

  if (!customer) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-base font-semibold text-slate-900">
          {messages.account.loginRequired}
        </p>
        <Link
          href={`/${locale}/login`}
          className="mt-5 inline-flex min-h-[46px] items-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white"
        >
          {messages.auth.loginButton}
        </Link>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.push(`/${locale}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {formatTemplate(messages.account.welcome, { name: customer.name })}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {customer.email} • +91 {customer.mobile}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-4 w-4" />
          <span>{messages.auth.logout}</span>
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href={`/${locale}/account/orders`}
          className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-900"
        >
          <Package className="h-7 w-7 text-amber-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {messages.account.orders}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {messages.account.ordersSub}
          </p>
        </Link>

        <Link
          href={`/${locale}/account/addresses`}
          className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-900"
        >
          <MapPin className="h-7 w-7 text-sky-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {messages.account.addresses}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {messages.account.addressesSub}
          </p>
        </Link>

        <Link
          href={`/${locale}/account/wishlist`}
          className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-900"
        >
          <Heart className="h-7 w-7 text-rose-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {messages.account.wishlist}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {messages.account.wishlistSub}
          </p>
        </Link>
      </div>
    </div>
  );
}
