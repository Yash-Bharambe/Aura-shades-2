"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDownUp, Check, SlidersHorizontal, X } from "lucide-react";
import { pickLocalized, type Messages } from "@/lib/i18n";
import type { Category, Locale } from "@/lib/types";

interface FilterOption {
  value: string;
  label: string;
}

interface CatalogFiltersProps {
  locale: Locale;
  messages: Messages;
  categories: Category[];
  options: {
    minPrice: number;
    maxPrice: number;
    hasPrices: boolean;
    hasPolarized: boolean;
    brands: FilterOption[];
    shapes: FilterOption[];
    colors: FilterOption[];
    sizes: FilterOption[];
    genders: FilterOption[];
  };
}

interface FilterDraft {
  category: string;
  gender: string;
  minPrice: string;
  maxPrice: string;
  polarized: boolean;
  brand: string;
  shape: string;
  color: string;
  size: string;
}

type Sheet = "sort" | "filter" | null;
type SortOption = "newest" | "price_asc" | "price_desc" | "rating";

const sortOptions: { value: SortOption; message: keyof Messages["catalog"] }[] = [
  { value: "newest", message: "sortNewest" },
  { value: "price_asc", message: "sortPriceLow" },
  { value: "price_desc", message: "sortPriceHigh" },
  { value: "rating", message: "sortRating" },
];

export function CatalogFilters({
  locale,
  messages,
  categories,
  options,
}: CatalogFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [sheet, setSheet] = useState<Sheet>(null);

  const createDraft = (): FilterDraft => ({
    category: searchParams.get("category") ?? "",
    gender:
      searchParams.get("gender") ??
      (options.genders.some((gender) => gender.value === "unisex")
        ? "unisex"
        : "all"),
    minPrice: searchParams.get("minPrice") ?? String(options.minPrice),
    maxPrice: searchParams.get("maxPrice") ?? String(options.maxPrice),
    polarized: searchParams.get("polarized") === "true",
    brand: searchParams.get("brand") ?? "",
    shape: searchParams.get("shape") ?? "",
    color: searchParams.get("color") ?? "",
    size: searchParams.get("size") ?? "",
  });

  const [draft, setDraft] = useState<FilterDraft>(createDraft);
  const sort = (searchParams.get("sort") ?? "newest") as SortOption;
  const lowerBound = options.minPrice;
  const upperBound = options.maxPrice;
  const clampPrice = (value: number) =>
    Math.min(upperBound, Math.max(lowerBound, value));
  const draftMin = Number(draft.minPrice);
  const draftMax = Number(draft.maxPrice);
  const sliderMin = clampPrice(
    Number.isFinite(draftMin) ? draftMin : lowerBound
  );
  const sliderMax = clampPrice(
    Number.isFinite(draftMax) ? draftMax : upperBound
  );
  const hasAttributeFilters =
    categories.length > 0 ||
    options.genders.length > 0 ||
    options.brands.length > 0 ||
    options.shapes.length > 0 ||
    options.colors.length > 0 ||
    options.sizes.length > 0;

  const navigate = (params: URLSearchParams) => {
    params.delete("page");
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  const openFilterSheet = () => {
    setDraft(createDraft());
    setSheet("filter");
  };

  const selectSort = (value: SortOption) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set("sort", value);
    navigate(next);
    setSheet(null);
  };

  const applyFilters = () => {
    const next = new URLSearchParams(searchParams.toString());
    const minValue = clampPrice(
      draft.minPrice === "" ? lowerBound : Number(draft.minPrice)
    );
    const maxValue = clampPrice(
      draft.maxPrice === "" ? upperBound : Number(draft.maxPrice)
    );
    const minPrice = Math.min(minValue, maxValue);
    const maxPrice = Math.max(minValue, maxValue);
    const values: Record<string, string> = {
      category: draft.category,
      gender: draft.gender === "unisex" ? "" : draft.gender,
      polarized: draft.polarized ? "true" : "",
      minPrice: minPrice > lowerBound ? String(minPrice) : "",
      maxPrice: maxPrice < upperBound ? String(maxPrice) : "",
      brand: draft.brand,
      shape: draft.shape,
      color: draft.color,
      size: draft.size,
    };

    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }

    navigate(next);
    setSheet(null);
  };

  const resetFilters = () => {
    const next = new URLSearchParams(searchParams.toString());
    for (const key of [
      "category",
      "gender",
      "polarized",
      "minPrice",
      "maxPrice",
      "brand",
      "shape",
      "color",
      "size",
    ]) {
      next.delete(key);
    }
    navigate(next);
    setDraft({
      category: "",
      gender: options.genders.some((gender) => gender.value === "unisex")
        ? "unisex"
        : "all",
      minPrice: String(lowerBound),
      maxPrice: String(upperBound),
      polarized: false,
      brand: "",
      shape: "",
      color: "",
      size: "",
    });
  };

  const setDraftField = (key: keyof FilterDraft, value: string | boolean) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  return (
    <>
      <div
        aria-hidden={Boolean(sheet)}
        className="fixed inset-x-0 bottom-0 z-40 !m-0 grid grid-cols-2 border-t border-slate-200 bg-white shadow-[0_-4px_16px_rgba(15,23,42,0.08)]"
      >
        <button
          type="button"
          onClick={() => setSheet("sort")}
          className="inline-flex min-h-14 items-center justify-center gap-2 border-r border-slate-200 text-sm font-semibold text-slate-800"
        >
          <ArrowDownUp className="h-4 w-4" />
          {messages.catalog.sort}
        </button>
        <button
          type="button"
          onClick={openFilterSheet}
          className="inline-flex min-h-14 items-center justify-center gap-2 text-sm font-semibold text-slate-800"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {messages.catalog.filterBy}
        </button>
      </div>

      {sheet && (
        <>
          <button
            type="button"
            aria-label={messages.catalog.close}
            onClick={() => setSheet(null)}
            className="fixed inset-0 z-50 !m-0 !p-0 bg-slate-950/40"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="catalog-sheet-title"
            className="fixed inset-x-0 bottom-0 z-[51] !m-0 !pb-0 max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-white px-5 pt-5 shadow-2xl"
          >
            <div className="mx-auto w-full max-w-2xl">
              <div className="mb-4 flex items-center justify-between">
                <h2
                  id="catalog-sheet-title"
                  className="text-lg font-bold text-slate-900"
                >
                  {sheet === "sort"
                    ? messages.catalog.sort
                    : messages.catalog.filterBy}
                </h2>
                <button
                  type="button"
                  onClick={() => setSheet(null)}
                  aria-label={messages.catalog.close}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {sheet === "sort" ? (
                <div className="divide-y divide-slate-100">
                  {sortOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => selectSort(option.value)}
                      className="flex min-h-12 w-full items-center justify-between py-2 text-left text-sm font-medium text-slate-800"
                    >
                      {messages.catalog[option.message]}
                      {sort === option.value && (
                        <Check className="h-4 w-4 text-emerald-700" />
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-5">
                  {options.hasPrices && (
                    <>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-slate-600">
                      {messages.catalog.minPrice}
                      <div className="mt-1 flex min-h-11 items-center rounded-xl border border-slate-300 px-3">
                        <span className="mr-1">₹</span>
                        <input
                          type="number"
                          min={lowerBound}
                          max={upperBound}
                          step="1"
                          inputMode="numeric"
                          value={draft.minPrice}
                          onChange={(event) =>
                            setDraftField("minPrice", event.target.value)
                          }
                          className="w-full bg-transparent text-sm text-slate-900 outline-none"
                        />
                      </div>
                    </label>
                    <label className="block text-xs font-medium text-slate-600">
                      {messages.catalog.maxPrice}
                      <div className="mt-1 flex min-h-11 items-center rounded-xl border border-slate-300 px-3">
                        <span className="mr-1">₹</span>
                        <input
                          type="number"
                          min={lowerBound}
                          max={upperBound}
                          step="1"
                          inputMode="numeric"
                          value={draft.maxPrice}
                          onChange={(event) =>
                            setDraftField("maxPrice", event.target.value)
                          }
                          className="w-full bg-transparent text-sm text-slate-900 outline-none"
                        />
                      </div>
                    </label>
                  </div>

                  <div>
                    <div className="relative h-8">
                      <input
                        aria-label={messages.catalog.minPrice}
                        type="range"
                        min={lowerBound}
                        max={upperBound}
                        value={sliderMin}
                        disabled={lowerBound >= upperBound}
                        onChange={(event) =>
                          setDraftField(
                            "minPrice",
                            String(Math.min(Number(event.target.value), sliderMax))
                          )
                        }
                        className="pointer-events-none absolute inset-0 h-8 w-full appearance-none bg-transparent accent-slate-900 [&::-moz-range-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:pointer-events-auto"
                      />
                      <input
                        aria-label={messages.catalog.maxPrice}
                        type="range"
                        min={lowerBound}
                        max={upperBound}
                        value={sliderMax}
                        disabled={lowerBound >= upperBound}
                        onChange={(event) =>
                          setDraftField(
                            "maxPrice",
                            String(Math.max(Number(event.target.value), sliderMin))
                          )
                        }
                        className="pointer-events-none absolute inset-0 h-8 w-full appearance-none bg-transparent accent-slate-900 [&::-moz-range-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:pointer-events-auto"
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>₹{lowerBound}</span>
                      <span>₹{upperBound}</span>
                    </div>
                  </div>
                    </>
                  )}

                  {hasAttributeFilters && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {categories.length > 0 && (
                    <label className="text-xs font-medium text-slate-600">
                      {messages.catalog.category}
                      <select
                        value={draft.category}
                        onChange={(event) =>
                          setDraftField("category", event.target.value)
                        }
                        className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900"
                      >
                        <option value="">{messages.catalog.allCategories}</option>
                        {categories.map((category) => (
                          <option key={category.categoryId} value={category.slug}>
                            {pickLocalized(
                              locale,
                              category.nameEn,
                              category.nameHi
                            )}
                          </option>
                        ))}
                      </select>
                    </label>
                    )}
                    {options.genders.length > 0 && (
                    <label className="text-xs font-medium text-slate-600">
                      {messages.catalog.gender}
                      <select
                        value={draft.gender}
                        onChange={(event) =>
                          setDraftField("gender", event.target.value)
                        }
                        className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900"
                      >
                        <option value="all">{messages.catalog.allValues}</option>
                        {options.genders.map((gender) => (
                          <option key={gender.value} value={gender.value}>
                            {gender.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    )}
                    {options.brands.length > 0 && (
                    <label className="text-xs font-medium text-slate-600">
                      {messages.product.brand}
                      <select
                        value={draft.brand}
                        onChange={(event) =>
                          setDraftField("brand", event.target.value)
                        }
                        className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900"
                      >
                        <option value="">{messages.catalog.allValues}</option>
                        {options.brands.map((brand) => (
                          <option key={brand.value} value={brand.value}>
                            {brand.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    )}
                    {options.shapes.length > 0 && (
                    <label className="text-xs font-medium text-slate-600">
                      {messages.product.frameType}
                      <AttributeSelect
                        value={draft.shape}
                        options={options.shapes}
                        allLabel={messages.catalog.allValues}
                        onChange={(value) => setDraftField("shape", value)}
                      />
                    </label>
                    )}
                    {options.colors.length > 0 && (
                    <label className="text-xs font-medium text-slate-600">
                      {messages.product.frameColour}
                      <AttributeSelect
                        value={draft.color}
                        options={options.colors}
                        allLabel={messages.catalog.allValues}
                        onChange={(value) => setDraftField("color", value)}
                      />
                    </label>
                    )}
                    {options.sizes.length > 0 && (
                    <label className="text-xs font-medium text-slate-600">
                      {messages.product.size}
                      <AttributeSelect
                        value={draft.size}
                        options={options.sizes}
                        allLabel={messages.catalog.allValues}
                        onChange={(value) => setDraftField("size", value)}
                      />
                    </label>
                    )}
                    </div>
                  )}

                  {options.hasPolarized && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={draft.polarized}
                      onChange={(event) =>
                        setDraftField("polarized", event.target.checked)
                      }
                      className="h-4 w-4 accent-slate-900"
                    />
                    {messages.catalog.polarized}
                  </label>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-1 pb-4">
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="min-h-12 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                    >
                      {messages.catalog.reset}
                    </button>
                    <button
                      type="button"
                      onClick={applyFilters}
                      className="min-h-12 rounded-xl bg-slate-900 text-sm font-bold text-white"
                    >
                      {messages.catalog.apply}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </>
  );
}

function AttributeSelect({
  value,
  options,
  allLabel,
  onChange,
}: {
  value: string;
  options: FilterOption[];
  allLabel: string;
  onChange: (value: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900"
    >
      <option value="">{allLabel}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
