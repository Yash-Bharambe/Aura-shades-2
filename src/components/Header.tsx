"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Globe, Search, ShoppingBag, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import type { Messages } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

interface HeaderProps {
  locale: Locale;
  messages: Messages;
  storeDisplayName?: string;
}

export function Header({
  locale,
  messages,
  storeDisplayName,
}: HeaderProps) {
  const { totalItems, hydrated } = useCart();
  const { customer } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [searchValue, setSearchValue] = useState(searchParams.get("q") ?? "");
  const [mounted, setMounted] = useState(false);
  const previousPathname = useRef(pathname);

  const isHomePage = pathname === `/${locale}` || pathname === `/${locale}/`;
  const isSignupPage =
    pathname === `/${locale}/signup` || pathname === `/${locale}/signup/`;
  const isLoginPage =
    pathname === `/${locale}/login` || pathname === `/${locale}/login/`;

  useEffect(() => {
    setMounted(true);
    if (previousPathname.current !== pathname) {
      window.history.replaceState(
        { ...window.history.state, __auraInApp: true },
        ""
      );
      previousPathname.current = pathname;
    }
  }, [pathname]);

  const otherLocale: Locale = locale === "en" ? "hi" : "en";
  const swappedPath = pathname.replace(/^\/(en|hi)(?=\/|$)/, `/${otherLocale}`);
  const queryString = searchParams.toString();
  const switchHref = queryString ? `${swappedPath}?${queryString}` : swappedPath;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchValue.trim()) {
      params.set("q", searchValue.trim());
    }
    const qs = params.toString();
    router.push(`/${locale}/products${qs ? `?${qs}` : ""}`);
  };

  const handleBack = () => {
    if (window.history.state?.__auraInApp === true) {
      router.back();
    } else {
      router.push(`/${locale}`);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 shrink-0 items-center gap-1">
            {!isHomePage && !isSignupPage && (
              <button
                type="button"
                onClick={handleBack}
                aria-label={messages.nav.back}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 hover:text-slate-950"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <Link
              href={`/${locale}`}
              className="flex min-h-[44px] items-center"
              aria-label={storeDisplayName || messages.brand.name}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logoAS_horizontal.png"
                alt={storeDisplayName || messages.brand.name}
                className="h-7 w-auto object-contain sm:h-10"
              />
            </Link>
          </div>

          {/* Desktop Search (hidden on homepage for a clean top bar) */}
          {!isHomePage && !isSignupPage && !isLoginPage && (
            <form
              onSubmit={handleSearch}
              className="mx-4 hidden max-w-md flex-1 items-center md:flex"
            >
              <div className="relative w-full">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  placeholder={messages.nav.searchPlaceholder}
                  className="w-full rounded-full border border-slate-300 bg-slate-50 py-2 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
              </div>
            </form>
          )}

          {/* Actions */}
          <div className="flex items-center gap-1 sm:gap-2">
            <Link
              href={`/${locale}/products`}
              className="hidden min-h-[44px] items-center px-3 text-sm font-medium text-slate-700 hover:text-slate-900 sm:inline-flex"
            >
              {messages.nav.shop}
            </Link>

            <Link
              href={switchHref}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300 px-2 text-xs font-semibold text-slate-700 hover:border-slate-900 hover:text-slate-900 sm:min-h-[44px] sm:px-3"
              aria-label="Switch language"
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{messages.nav.switchLang}</span>
            </Link>

            <Link
              href={`/${locale}/cart`}
              className="relative inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-slate-100 text-slate-900 hover:bg-slate-200 sm:min-h-[44px] sm:min-w-[44px]"
              aria-label={messages.nav.cart}
            >
              <ShoppingBag className="h-5 w-5" />
              {mounted && hydrated && totalItems > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-slate-950">
                  {totalItems}
                </span>
              )}
            </Link>

            <Link
              href={customer ? `/${locale}/account` : `/${locale}/login`}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900 hover:border-slate-900 sm:min-h-[44px] sm:min-w-[44px]"
              aria-label={customer ? messages.nav.account : messages.nav.login}
              title={customer ? customer.name : messages.nav.login}
            >
              <User className="h-5 w-5" />
            </Link>
          </div>
        </div>

        {/* Mobile Search (hidden on homepage) */}
        {!isHomePage && !isSignupPage && !isLoginPage && (
          <form onSubmit={handleSearch} className="mt-2 flex md:hidden">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder={messages.nav.searchPlaceholder}
                className="w-full rounded-full border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </form>
        )}
      </div>
    </header>
  );
}
