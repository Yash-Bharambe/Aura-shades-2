"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { pickLocalized, type Messages } from "@/lib/i18n";
import type { Category, Locale } from "@/lib/types";

interface CatalogFiltersProps {
  locale: Locale;
  messages: Messages;
  categories: Category[];
  defaultOpen?: boolean;
}

export function CatalogFilters({
  locale,
  messages,
  categories,
  defaultOpen = false,
}: CatalogFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(defaultOpen);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (!value || value === "all") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    next.delete("page");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const clearAll = () => {
    router.push(pathname);
  };

  const currentCategory = searchParams.get("category") ?? "";
  const requestedGender = searchParams.get("gender");
  const currentGender =
    requestedGender === "men" || requestedGender === "women"
      ? requestedGender
      : "unisex";
  const currentMaxPrice = searchParams.get("maxPrice") ?? "";
  const currentPolarized = searchParams.get("polarized") === "true";
  const currentSort = searchParams.get("sort") ?? "newest";
  const hasFilters =
    Boolean(searchParams.get("q")) ||
    Boolean(currentCategory) ||
    currentGender !== "unisex" ||
    Boolean(currentMaxPrice) ||
    currentPolarized;

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between px-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-[44px] flex-1 items-center gap-2 text-left text-sm font-semibold text-slate-900"
        >
          {open ? (
            <Minus className="h-4 w-4 text-slate-700" />
          ) : (
            <Plus className="h-4 w-4 text-slate-700" />
          )}
          <span>{messages.catalog.filters}</span>
        </button>

        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="min-h-[44px] px-2 text-xs font-semibold text-emerald-700 hover:underline"
          >
            {messages.catalog.clearFilters}
          </button>
        )}
      </div>

      {open && (
        <div className="border-t border-slate-100 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {/* Category */}
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-slate-600">
                {messages.catalog.category}
              </span>
              <select
                value={currentCategory}
                onChange={(e) => updateParam("category", e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
              >
                <option value="">{messages.catalog.allCategories}</option>
                {categories.map((cat) => (
                  <option key={cat.categoryId} value={cat.slug}>
                    {pickLocalized(locale, cat.nameEn, cat.nameHi)}
                  </option>
                ))}
              </select>
            </label>

            {/* Gender */}
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-slate-600">
                {messages.catalog.gender}
              </span>
              <select
                value={currentGender}
                onChange={(e) => updateParam("gender", e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
              >
                <option value="unisex">{messages.enums.gender.unisex}</option>
                <option value="men">{messages.enums.gender.men}</option>
                <option value="women">{messages.enums.gender.women}</option>
              </select>
            </label>

            {/* Max Price */}
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-slate-600">
                {messages.catalog.priceRange}
              </span>
              <input
                type="number"
                value={currentMaxPrice}
                min="1"
                step="1"
                inputMode="numeric"
                placeholder={messages.catalog.anyPrice}
                onChange={(e) => updateParam("maxPrice", e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
              />
            </label>

            {/* Sort */}
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-slate-600">
                {messages.catalog.sort}
              </span>
              <select
                value={currentSort}
                onChange={(e) => updateParam("sort", e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
              >
                <option value="newest">{messages.catalog.sortNewest}</option>
                <option value="price_asc">{messages.catalog.sortPriceLow}</option>
                <option value="price_desc">{messages.catalog.sortPriceHigh}</option>
                <option value="rating">{messages.catalog.sortRating}</option>
              </select>
            </label>

            {/* Polarized toggle */}
            <label className="col-span-2 flex min-h-[44px] cursor-pointer items-center gap-2 self-end rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 sm:col-span-1">
              <input
                type="checkbox"
                checked={currentPolarized}
                onChange={(e) =>
                  updateParam("polarized", e.target.checked ? "true" : "")
                }
                className="h-4 w-4 accent-slate-900"
              />
              <span>{messages.catalog.polarized}</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
