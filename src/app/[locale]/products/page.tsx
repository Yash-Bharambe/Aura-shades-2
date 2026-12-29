import { Suspense } from "react";
import Link from "next/link";
import { CatalogFilters } from "@/components/CatalogFilters";
import { ProductCard } from "@/components/ProductCard";
import { formatTemplate, getMessages, normalizeLocale } from "@/lib/i18n";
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

  const query: CatalogQuery = {
    q: str(sp.q),
    category: str(sp.category),
    gender: str(sp.gender) ?? "unisex",
    polarized: str(sp.polarized) === "true",
    maxPrice: str(sp.maxPrice) ? Number(str(sp.maxPrice)) : undefined,
    sort: (str(sp.sort) as CatalogQuery["sort"]) ?? "newest",
  };

  const [categories, products] = await Promise.all([
    catalogRepo.getCategories(),
    catalogRepo.listProducts(query),
  ]);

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
    <div className="space-y-6">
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
