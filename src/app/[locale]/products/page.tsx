import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CatalogFilters } from "@/components/CatalogFilters";
import { ProductCard } from "@/components/ProductCard";
import {
  formatTemplate,
  getMessages,
  normalizeLocale,
  pickLocalized,
} from "@/lib/i18n";
import { catalogRepo } from "@/lib/repos/catalog";
import type { CatalogQuery } from "@/lib/types";

const PAGE_SIZE = 20;

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = normalizeLocale((await params).locale);
  const sp = await searchParams;
  const messages = getMessages(locale);

  const str = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;

  const [categoryRecords, allProducts] = await Promise.all([
    catalogRepo.getCategories(),
    catalogRepo.listAllProducts(),
  ]);

  const activeProducts = allProducts.filter(
    (product) => product.status === "active"
  );
  const isNonEmpty = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    return Boolean(trimmed && trimmed.toLowerCase() !== "n/a");
  };
  const activeCategorySlugs = new Set(
    activeProducts.flatMap((product) =>
      product.categorySlugs.filter(isNonEmpty)
    )
  );
  const categories = categoryRecords
    .filter(
      (category) =>
        activeCategorySlugs.has(category.slug) &&
        (isNonEmpty(category.nameEn) || isNonEmpty(category.nameHi))
    )
    .map((category) => {
      const nameEn = category.nameEn.trim();
      const nameHi = category.nameHi?.trim() ?? "";
      return {
        ...category,
        nameEn: nameEn || nameHi,
        nameHi: nameHi || nameEn || null,
      };
    });
  const prices = activeProducts
    .map((product) => product.price)
    .filter(Number.isFinite);
  const brands = [
    ...new Map(
      activeProducts
        .filter((product) => isNonEmpty(product.brand))
        .map((product) => [
          product.brand,
          { value: product.brand, label: product.brand.trim() },
        ] as const)
    ).values(),
  ];
  const shapes = [
    ...new Set(activeProducts.map((product) => product.frameType)),
  ]
    .filter(isNonEmpty)
    .map((value) => ({
      value,
      label: messages.enums.frame_type[value] ?? value.trim(),
    }));
  const colors = [
    ...new Map(
      activeProducts.flatMap((product) =>
        product.variants.flatMap((variant) => {
          const value = isNonEmpty(variant.frameColorEn)
            ? variant.frameColorEn
            : variant.frameColorHi ?? "";
          if (!isNonEmpty(value)) return [];
          const label =
            pickLocalized(
              locale,
              variant.frameColorEn,
              variant.frameColorHi
            ).trim() || value.trim();
          return [[value, { value, label }] as const];
        })
      )
    ).values(),
  ];
  const sizes = [
    ...new Set(activeProducts.map((product) => product.size)),
  ]
    .filter(isNonEmpty)
    .map((value) => ({
      value,
      label: messages.enums.size[value] ?? value.trim(),
    }));
  const genders = [
    ...new Set(activeProducts.map((product) => product.gender)),
  ]
    .filter(isNonEmpty)
    .map((value) => ({
      value,
      label: messages.enums.gender[value] ?? value.trim(),
    }));
  const filterOptions = {
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    hasPrices: prices.length > 0,
    hasPolarized: activeProducts.some((product) => product.polarized),
    brands,
    shapes,
    colors,
    sizes,
    genders,
  };

  let query: CatalogQuery = {
    q: str(sp.q),
    category: str(sp.category),
    gender: str(sp.gender) ?? "unisex",
    polarized: str(sp.polarized) === "true",
    minPrice: str(sp.minPrice) ? Number(str(sp.minPrice)) : undefined,
    maxPrice: str(sp.maxPrice) ? Number(str(sp.maxPrice)) : undefined,
    brand: str(sp.brand),
    shape: str(sp.shape) as CatalogQuery["shape"],
    color: str(sp.color),
    size: str(sp.size) as CatalogQuery["size"],
    sort: (str(sp.sort) as CatalogQuery["sort"]) ?? "newest",
  };
  const droppedFilters = new Set<string>();
  const dropFilter = (queryKey: keyof CatalogQuery, urlKey: string) => {
    delete query[queryKey];
    if (str(sp[urlKey]) !== undefined) droppedFilters.add(urlKey);
  };

  if (
    query.category &&
    !categories.some((category) => category.slug === query.category)
  ) {
    dropFilter("category", "category");
  }
  if (
    query.gender &&
    query.gender !== "all" &&
    !genders.some((gender) => gender.value === query.gender)
  ) {
    dropFilter("gender", "gender");
  }
  if (query.polarized && !filterOptions.hasPolarized) {
    dropFilter("polarized", "polarized");
  }
  if (query.brand && !brands.some((brand) => brand.value === query.brand)) {
    dropFilter("brand", "brand");
  }
  if (query.shape && !shapes.some((shape) => shape.value === query.shape)) {
    dropFilter("shape", "shape");
  }
  if (query.color && !colors.some((color) => color.value === query.color)) {
    dropFilter("color", "color");
  }
  if (query.size && !sizes.some((size) => size.value === query.size)) {
    dropFilter("size", "size");
  }
  if (!filterOptions.hasPrices) {
    if (query.minPrice !== undefined) dropFilter("minPrice", "minPrice");
    if (query.maxPrice !== undefined) dropFilter("maxPrice", "maxPrice");
  } else {
    if (
      query.minPrice !== undefined &&
      (!Number.isFinite(query.minPrice) ||
        query.minPrice > filterOptions.maxPrice)
    ) {
      dropFilter("minPrice", "minPrice");
    } else if (
      query.minPrice !== undefined &&
      query.minPrice <= filterOptions.minPrice
    ) {
      dropFilter("minPrice", "minPrice");
    }
    if (
      query.maxPrice !== undefined &&
      (!Number.isFinite(query.maxPrice) ||
        query.maxPrice < filterOptions.minPrice)
    ) {
      dropFilter("maxPrice", "maxPrice");
    } else if (
      query.maxPrice !== undefined &&
      query.maxPrice >= filterOptions.maxPrice
    ) {
      dropFilter("maxPrice", "maxPrice");
    }
  }

  let products = await catalogRepo.listProducts(query);
  if (!products.length) {
    const originalQuery = { ...query };
    const pruneOrder: {
      queryKey: keyof CatalogQuery;
      urlKey: string;
    }[] = [
      { queryKey: "color", urlKey: "color" },
      { queryKey: "size", urlKey: "size" },
      { queryKey: "shape", urlKey: "shape" },
      { queryKey: "brand", urlKey: "brand" },
      { queryKey: "category", urlKey: "category" },
      { queryKey: "gender", urlKey: "gender" },
      { queryKey: "polarized", urlKey: "polarized" },
      { queryKey: "minPrice", urlKey: "minPrice" },
      { queryKey: "maxPrice", urlKey: "maxPrice" },
    ];
    const prunedFilters = new Set<string>();

    for (const filter of pruneOrder) {
      if (
        query[filter.queryKey] === undefined ||
        query[filter.queryKey] === false ||
        (filter.queryKey === "gender" && query.gender === "all")
      ) {
        continue;
      }
      delete query[filter.queryKey];
      prunedFilters.add(filter.urlKey);
      products = await catalogRepo.listProducts(query);
      if (products.length) break;
    }

    if (products.length) {
      for (const filter of prunedFilters) droppedFilters.add(filter);
    } else {
      query = originalQuery;
    }
  }

  if (droppedFilters.size) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(sp)) {
      const param = str(value);
      if (param && key !== "page" && !droppedFilters.has(key)) {
        next.set(key, param);
      }
    }
    const qs = next.toString();
    redirect(`/${locale}/products${qs ? `?${qs}` : ""}`);
  }

  const totalProducts = products.length;
  const totalPages = Math.max(1, Math.ceil(totalProducts / PAGE_SIZE));
  const rawPage = Number(str(sp.page) ?? "1");
  const currentPage = Number.isFinite(rawPage)
    ? Math.min(Math.max(1, Math.floor(rawPage)), totalPages)
    : 1;

  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pagedProducts = products.slice(startIdx, startIdx + PAGE_SIZE);

  const fallbackProducts =
    totalProducts === 0 ? await catalogRepo.getFeaturedProducts() : [];

  const pageHref = (pageNum: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      const val = str(v);
      if (val && k !== "page") next.set(k, val);
    }
    if (pageNum > 1) next.set("page", String(pageNum));
    const qs = next.toString();
    return `/${locale}/products${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          {messages.catalog.title}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {totalProducts > 0
            ? formatTemplate(messages.catalog.showingRange, {
                from: startIdx + 1,
                to: startIdx + pagedProducts.length,
                total: totalProducts,
              })
            : formatTemplate(messages.catalog.resultsCount, { count: 0 })}
          {query.q ? ` — "${query.q}"` : ""}
        </p>
      </div>

      <Suspense fallback={<div className="h-12 rounded-xl border bg-white" />}>
        <CatalogFilters
          locale={locale}
          messages={messages}
          categories={categories}
          options={filterOptions}
        />
      </Suspense>

      {pagedProducts.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {pagedProducts.map((product) => (
              <ProductCard
                key={product.productId}
                product={product}
                locale={locale}
                messages={messages}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex flex-wrap items-center justify-center gap-2 pt-4"
            >
              {currentPage > 1 && (
                <Link
                  href={pageHref(currentPage - 1)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  {messages.catalog.prevPage}
                </Link>
              )}

              <span className="px-3 text-sm font-medium text-slate-600">
                {formatTemplate(messages.catalog.pageOf, {
                  page: currentPage,
                  total: totalPages,
                })}
              </span>

              {currentPage < totalPages && (
                <Link
                  href={pageHref(currentPage + 1)}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  {messages.catalog.nextPage}
                </Link>
              )}
            </nav>
          )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-base font-semibold text-slate-900">
              {messages.catalog.noResults}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {messages.catalog.noResultsHint}
            </p>
          </div>

          <div>
            <h2 className="mb-3 text-lg font-bold text-slate-900">
              {messages.catalog.popularPicks}
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {fallbackProducts.map((product) => (
                <ProductCard
                  key={product.productId}
                  product={product}
                  locale={locale}
                  messages={messages}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
