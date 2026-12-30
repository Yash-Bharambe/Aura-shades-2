"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  FRAME_SHAPES,
  formatINRAdmin,
  getEffectiveVariantMrp,
  getEffectiveVariantPrice,
  getVariantPriceRange,
} from "@/lib/admin/product-validation";
import { getVariantImages } from "@/lib/product-presentation";
import type { Product, ProductVariant } from "@/lib/types";

const PAGE_SIZE = 25;

interface InlineDraft {
  price: string;
  mrp: string;
  availableStock: string;
}

function AdminProductsListContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);

  const [inlineDrafts, setInlineDrafts] = useState<Record<string, InlineDraft>>(
    {}
  );
  const [inlineSavingId, setInlineSavingId] = useState<string | null>(null);
  const [inlineErrorById, setInlineErrorById] = useState<Record<string, string>>(
    {}
  );
  const [inlineSavedId, setInlineSavedId] = useState<string | null>(null);

  // URL-synced filters
  const q = searchParams.get("q") ?? "";
  const brandFilter = searchParams.get("brand") ?? "";
  const shapeFilter = searchParams.get("shape") ?? "";
  const statusFilter = searchParams.get("status") ?? "";
  const stockFilter = searchParams.get("stock") ?? "";
  const sortBy = searchParams.get("sort") ?? "newest";
  const pageParam = Number(searchParams.get("page") ?? "1");

  const [searchInput, setSearchInput] = useState(q);
  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const updateUrl = useCallback(
    (patch: Record<string, string>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, val] of Object.entries(patch)) {
        if (!val) next.delete(key);
        else next.set(key, val);
      }
      if (!("page" in patch)) {
        next.delete("page");
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // Debounce search input into URL
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== q) {
        updateUrl({ q: searchInput.trim() });
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput, q, updateUrl]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/products", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (!res.ok) {
        setError("Could not load products.");
        return;
      }
      const data = await res.json();
      setProducts(data.products ?? []);
    } catch {
      setError("Network error while loading products.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Distinct brand list for filter dropdown
  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.brand && p.brand.trim()) set.add(p.brand.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = products.filter((p) => {
      if (needle) {
        const hit =
          p.nameEn.toLowerCase().includes(needle) ||
          (p.nameHi ?? "").toLowerCase().includes(needle) ||
          p.brand.toLowerCase().includes(needle) ||
          p.variants.some((v) => v.sku.toLowerCase().includes(needle));
        if (!hit) return false;
      }
      if (brandFilter && p.brand.trim() !== brandFilter) return false;
      if (shapeFilter && p.frameType !== shapeFilter) return false;
      if (statusFilter && p.status !== statusFilter) return false;

      if (stockFilter) {
        const totalStock = p.variants.reduce(
          (sum, v) => sum + v.availableStock,
          0
        );
        if (stockFilter === "in_stock" && totalStock <= 0) return false;
        if (stockFilter === "low_stock" && (totalStock <= 0 || totalStock > 10))
          return false;
        if (stockFilter === "out_of_stock" && totalStock > 0) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      const aStock = a.variants.reduce((s, v) => s + v.availableStock, 0);
      const bStock = b.variants.reduce((s, v) => s + v.availableStock, 0);
      switch (sortBy) {
        case "name_asc":
          return a.nameEn.localeCompare(b.nameEn);
        case "price_asc":
          return getVariantPriceRange(a).min - getVariantPriceRange(b).min;
        case "price_desc":
          return getVariantPriceRange(b).max - getVariantPriceRange(a).max;
        case "stock_asc":
          return aStock - bStock;
        case "stock_desc":
          return bStock - aStock;
        case "newest":
        default:
          return b.createdAt.localeCompare(a.createdAt);
      }
    });

    return list;
  }, [products, q, brandFilter, shapeFilter, statusFilter, stockFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Number.isFinite(pageParam)
    ? Math.min(Math.max(1, Math.floor(pageParam)), totalPages)
    : 1;
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pagedProducts = filteredProducts.slice(pageStart, pageStart + PAGE_SIZE);

  const toggleExpand = (product: Product) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(product.productId)) {
        next.delete(product.productId);
      } else {
        next.add(product.productId);
        // Seed inline drafts for this product's variants
        setInlineDrafts((curr) => {
          const updated = { ...curr };
          for (const v of product.variants) {
            if (!updated[v.productVariantId]) {
              updated[v.productVariantId] = {
                price: String(getEffectiveVariantPrice(product, v)),
                mrp: String(getEffectiveVariantMrp(product, v)),
                availableStock: String(v.availableStock),
              };
            }
          }
          return updated;
        });
      }
      return next;
    });
  };

  const handleInlineSave = async (product: Product, variant: ProductVariant) => {
    const draft = inlineDrafts[variant.productVariantId];
    if (!draft) return;

    const priceNum = Number(draft.price);
    const mrpNum = Number(draft.mrp);
    const stockNum = Number(draft.availableStock);

    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setInlineErrorById((p) => ({
        ...p,
        [variant.productVariantId]: "Price must be > 0.",
      }));
      return;
    }
    if (!Number.isFinite(mrpNum) || mrpNum < priceNum) {
      setInlineErrorById((p) => ({
        ...p,
        [variant.productVariantId]: "MRP must be ≥ price.",
      }));
      return;
    }
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      setInlineErrorById((p) => ({
        ...p,
        [variant.productVariantId]: "Stock must be integer ≥ 0.",
      }));
      return;
    }

    setInlineSavingId(variant.productVariantId);
    setInlineErrorById((p) => {
      const n = { ...p };
      delete n[variant.productVariantId];
      return n;
    });

    try {
      const res = await fetch(
        `/api/v1/admin/products/${product.productId}/variants/${variant.productVariantId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            price: priceNum,
            mrp: mrpNum,
            availableStock: stockNum,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setInlineErrorById((p) => ({
          ...p,
          [variant.productVariantId]:
            data?.error?.message ?? "Save failed.",
        }));
        return;
      }

      const updatedProduct = data.product as Product;
      setProducts((prev) =>
        prev.map((p) =>
          p.productId === updatedProduct.productId ? updatedProduct : p
        )
      );
      setInlineSavedId(variant.productVariantId);
      setTimeout(() => {
        setInlineSavedId((id) =>
          id === variant.productVariantId ? null : id
        );
      }, 1600);
    } catch {
      setInlineErrorById((p) => ({
        ...p,
        [variant.productVariantId]: "Network error.",
      }));
    } finally {
      setInlineSavingId(null);
    }
  };

  const handleDuplicate = async (product: Product) => {
    setOpenMenuId(null);
    const res = await fetch(
      `/api/v1/admin/products/${product.productId}/duplicate`,
      { method: "POST" }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not duplicate product.");
      return;
    }
    const copy = data.product as Product;
    router.push(`/admin/products/${copy.productId}/edit`);
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    const res = await fetch(
      `/api/v1/admin/products/${archiveTarget.productId}/archive`,
      { method: "POST" }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not archive product.");
      setArchiveTarget(null);
      return;
    }
    const updated = data.product as Product;
    setProducts((prev) =>
      prev.map((p) => (p.productId === updated.productId ? updated : p))
    );
    setNotice(`"${updated.nameEn}" archived and hidden from store.`);
    setArchiveTarget(null);
  };

  const handleRestore = async (product: Product) => {
    setOpenMenuId(null);
    const res = await fetch(
      `/api/v1/admin/products/${product.productId}/restore`,
      { method: "POST" }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not restore product.");
      return;
    }
    const updated = data.product as Product;
    setProducts((prev) =>
      prev.map((p) => (p.productId === updated.productId ? updated : p))
    );
    setNotice(`"${updated.nameEn}" restored as Draft.`);
  };

  const hasFilters = Boolean(
    q || brandFilter || shapeFilter || statusFilter || stockFilter
  );

  const statusChip = (status: Product["status"]) => {
    if (status === "active") {
      return (
        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
          Active
        </span>
      );
    }
    if (status === "archived") {
      return (
        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          Archived
        </span>
      );
    }
    return (
      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
        Draft
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Products</h1>
          <p className="text-sm text-slate-500">
            {filteredProducts.length} of {products.length} product
            {products.length === 1 ? "" : "s"} · Expand any row to edit variant
            price &amp; stock inline.
          </p>
        </div>

        <Link
          href="/admin/products/new"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-bold text-amber-400 transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>Add product</span>
        </Link>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="grid gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, brand, or SKU..."
              aria-label="Search products"
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-slate-950 focus:bg-white"
            />
          </div>

          <select
            value={brandFilter}
            aria-label="Filter by brand"
            onChange={(e) => updateUrl({ brand: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
          >
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={shapeFilter}
            aria-label="Filter by shape"
            onChange={(e) => updateUrl({ shape: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
          >
            <option value="">All shapes</option>
            {FRAME_SHAPES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            aria-label="Filter by status"
            onChange={(e) => updateUrl({ status: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={stockFilter}
            aria-label="Filter by stock"
            onChange={(e) => updateUrl({ stock: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
          >
            <option value="">All stock</option>
            <option value="in_stock">In stock</option>
            <option value="low_stock">Low stock (1–10)</option>
            <option value="out_of_stock">Out of stock</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-500">Sort by:</span>
            <select
              value={sortBy}
              aria-label="Sort products"
              onChange={(e) => updateUrl({ sort: e.target.value })}
              className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
            >
              <option value="newest">Newest</option>
              <option value="name_asc">Name A–Z</option>
              <option value="price_asc">Price: Low → High</option>
              <option value="price_desc">Price: High → Low</option>
              <option value="stock_asc">Stock: Low → High</option>
              <option value="stock_desc">Stock: High → Low</option>
            </select>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                router.replace(pathname, { scroll: false });
              }}
              className="font-semibold text-amber-700 hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Table States */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading products...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-bold text-slate-900">No products yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Add your first sunglasses product to start selling.
          </p>
          <Link
            href="/admin/products/new"
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-bold text-amber-400"
          >
            <Plus className="h-4 w-4" />
            <span>Add product</span>
          </Link>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-bold text-slate-900">
            No products match your filters
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchInput("");
              router.replace(pathname, { scroll: false });
            }}
            className="mt-4 inline-flex min-h-[40px] items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-950 text-xs uppercase tracking-wider text-slate-200">
              <tr>
                <th className="w-10 p-3" aria-label="Expand" />
                <th className="p-3">Product</th>
                <th className="p-3">Brand</th>
                <th className="p-3">Variants</th>
                <th className="p-3">Price range</th>
                <th className="p-3">Stock</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedProducts.map((p) => {
                const isExpanded = expandedIds.has(p.productId);
                const totalStock = p.variants.reduce(
                  (s, v) => s + v.availableStock,
                  0
                );
                const range = getVariantPriceRange(p);
                const coverImg = p.variants
                  .map((v) => getVariantImages(v)[0])
                  .find(Boolean);
                const mrpToCheck = p.variants[0]
                  ? getEffectiveVariantMrp(p, p.variants[0])
                  : p.mrp;

                return (
                  <FragmentRow
                    key={p.productId}
                    product={p}
                    isExpanded={isExpanded}
                    totalStock={totalStock}
                    priceRange={range}
                    coverImgUrl={coverImg?.imageUrl ?? null}
                    showStrikethroughMrp={
                      range.min === range.max && mrpToCheck > range.min
                    }
                    mrpValue={mrpToCheck}
                    statusBadge={statusChip(p.status)}
                    openMenuId={openMenuId}
                    setOpenMenuId={setOpenMenuId}
                    onToggleExpand={() => toggleExpand(p)}
                    onDuplicate={() => handleDuplicate(p)}
                    onArchiveClick={() => {
                      setOpenMenuId(null);
                      setArchiveTarget(p);
                    }}
                    onRestoreClick={() => handleRestore(p)}
                    inlineDrafts={inlineDrafts}
                    setInlineDrafts={setInlineDrafts}
                    inlineSavingId={inlineSavingId}
                    inlineSavedId={inlineSavedId}
                    inlineErrorById={inlineErrorById}
                    onInlineSave={handleInlineSave}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination (25 per page) */}
      {totalPages > 1 && (
        <nav
          aria-label="Admin products pagination"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs"
        >
          <span className="text-slate-600">
            Showing {pageStart + 1}–
            {Math.min(pageStart + PAGE_SIZE, filteredProducts.length)} of{" "}
            {filteredProducts.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => updateUrl({ page: String(currentPage - 1) })}
              className="min-h-[36px] rounded-lg border border-slate-300 px-3 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-semibold text-slate-700">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => updateUrl({ page: String(currentPage + 1) })}
              className="min-h-[36px] rounded-lg bg-slate-950 px-3 font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </nav>
      )}

      {/* Archive Confirm Modal */}
      {archiveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-950">
              Archive &ldquo;{archiveTarget.nameEn}&rdquo;?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This hides the product from the storefront while preserving order
              history. You can restore it anytime from the overflow menu.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleArchive}
                className="min-h-[40px] rounded-xl bg-slate-950 px-4 text-xs font-bold text-amber-400 hover:bg-slate-800"
              >
                Archive product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface FragmentRowProps {
  product: Product;
  isExpanded: boolean;
  totalStock: number;
  priceRange: { min: number; max: number };
  coverImgUrl: string | null;
  showStrikethroughMrp: boolean;
  mrpValue: number;
  statusBadge: React.ReactNode;
  openMenuId: string | null;
  setOpenMenuId: (id: string | null) => void;
  onToggleExpand: () => void;
  onDuplicate: () => void;
  onArchiveClick: () => void;
  onRestoreClick: () => void;
  inlineDrafts: Record<string, InlineDraft>;
  setInlineDrafts: React.Dispatch<
    React.SetStateAction<Record<string, InlineDraft>>
  >;
  inlineSavingId: string | null;
  inlineSavedId: string | null;
  inlineErrorById: Record<string, string>;
  onInlineSave: (product: Product, variant: ProductVariant) => void;
}

function FragmentRow({
  product,
  isExpanded,
  totalStock,
  priceRange,
  coverImgUrl,
  showStrikethroughMrp,
  mrpValue,
  statusBadge,
  openMenuId,
  setOpenMenuId,
  onToggleExpand,
  onDuplicate,
  onArchiveClick,
  onRestoreClick,
  inlineDrafts,
  setInlineDrafts,
  inlineSavingId,
  inlineSavedId,
  inlineErrorById,
  onInlineSave,
}: FragmentRowProps) {
  const menuOpen = openMenuId === product.productId;

  return (
    <>
      <tr className="hover:bg-slate-50/80">
        <td className="p-3">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            aria-label={
              isExpanded
                ? `Collapse variants for ${product.nameEn}`
                : `Expand variants for ${product.nameEn}`
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </td>
        <td className="p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-[10px] text-slate-400">
              {coverImgUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coverImgUrl}
                  alt={product.nameEn}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>No img</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate font-bold text-slate-900">
                {product.nameEn}
              </p>
              <p className="text-xs capitalize text-slate-500">
                {product.frameType.replace("_", " ")} · {product.gender}
              </p>
            </div>
          </div>
        </td>
        <td className="p-3 text-xs font-medium text-slate-700">
          {product.brand || "—"}
        </td>
        <td className="p-3 text-xs font-semibold text-slate-800">
          {product.variants.length}
        </td>
        <td className="p-3 text-xs font-bold text-slate-900">
          {priceRange.min === priceRange.max
            ? formatINRAdmin(priceRange.min)
            : `${formatINRAdmin(priceRange.min)} – ${formatINRAdmin(
                priceRange.max
              )}`}
          {showStrikethroughMrp && (
            <span className="ml-1.5 font-normal text-slate-400 line-through">
              {formatINRAdmin(mrpValue)}
            </span>
          )}
        </td>
        <td className="p-3">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
              totalStock === 0
                ? "bg-rose-100 text-rose-700"
                : totalStock <= 10
                ? "bg-amber-100 text-amber-800"
                : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {totalStock}
          </span>
        </td>
        <td className="p-3">{statusBadge}</td>
        <td className="p-3 text-right">
          <div className="relative inline-flex items-center gap-1.5">
            <Link
              href={`/admin/products/${product.productId}/edit`}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:border-slate-950"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </Link>

            <button
              type="button"
              onClick={() =>
                setOpenMenuId(menuOpen ? null : product.productId)
              }
              aria-label={`More actions for ${product.nameEn}`}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-10 z-20 w-44 rounded-xl border border-slate-200 bg-white py-1 text-left text-xs shadow-lg">
                <Link
                  href={`/en/products/${product.slug}`}
                  target="_blank"
                  onClick={() => setOpenMenuId(null)}
                  className="flex items-center gap-2 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>View in store</span>
                </Link>
                <button
                  type="button"
                  onClick={onDuplicate}
                  className="flex w-full items-center gap-2 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicate</span>
                </button>
                {product.status === "archived" ? (
                  <button
                    type="button"
                    onClick={onRestoreClick}
                    className="flex w-full items-center gap-2 px-3 py-2 font-medium text-emerald-700 hover:bg-emerald-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restore</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onArchiveClick}
                    className="flex w-full items-center gap-2 px-3 py-2 font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>Archive</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </td>
      </tr>

      {isExpanded && (
        <tr className="bg-slate-50/90">
          <td colSpan={8} className="p-4">
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5">SKU</th>
                    <th className="p-2.5">Colours &amp; Size</th>
                    <th className="p-2.5">Selling Price (₹)</th>
                    <th className="p-2.5">MRP (₹)</th>
                    <th className="p-2.5">Stock</th>
                    <th className="p-2.5 text-right">Inline Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {product.variants.map((v) => {
                    const draft = inlineDrafts[v.productVariantId] ?? {
                      price: String(getEffectiveVariantPrice(product, v)),
                      mrp: String(getEffectiveVariantMrp(product, v)),
                      availableStock: String(v.availableStock),
                    };
                    const rowErr = inlineErrorById[v.productVariantId];
                    const isSaving = inlineSavingId === v.productVariantId;
                    const isSaved = inlineSavedId === v.productVariantId;

                    return (
                      <tr key={v.productVariantId}>
                        <td className="p-2.5 font-mono font-semibold text-slate-800">
                          {v.sku || "—"}
                        </td>
                        <td className="p-2.5 text-slate-600">
                          {v.frameColorEn || "—"} / {v.lensColorEn || "—"} ·{" "}
                          <span className="capitalize">
                            {v.size ?? product.size}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            aria-label={`Price for ${v.sku}`}
                            value={draft.price}
                            onChange={(e) =>
                              setInlineDrafts((curr) => ({
                                ...curr,
                                [v.productVariantId]: {
                                  ...draft,
                                  price: e.target.value,
                                },
                              }))
                            }
                            className="min-h-[34px] w-24 rounded-lg border border-slate-300 px-2 text-xs font-semibold"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            aria-label={`MRP for ${v.sku}`}
                            value={draft.mrp}
                            onChange={(e) =>
                              setInlineDrafts((curr) => ({
                                ...curr,
                                [v.productVariantId]: {
                                  ...draft,
                                  mrp: e.target.value,
                                },
                              }))
                            }
                            className="min-h-[34px] w-24 rounded-lg border border-slate-300 px-2 text-xs"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            aria-label={`Stock for ${v.sku}`}
                            value={draft.availableStock}
                            onChange={(e) =>
                              setInlineDrafts((curr) => ({
                                ...curr,
                                [v.productVariantId]: {
                                  ...draft,
                                  availableStock: e.target.value,
                                },
                              }))
                            }
                            className="min-h-[34px] w-20 rounded-lg border border-slate-300 px-2 text-xs font-semibold"
                          />
                        </td>
                        <td className="p-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {rowErr && (
                              <span className="text-[11px] font-medium text-rose-600">
                                {rowErr}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => onInlineSave(product, v)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-950 px-3 text-xs font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-50"
                            >
                              {isSaved ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>Saved</span>
                                </>
                              ) : isSaving ? (
                                "Saving..."
                              ) : (
                                "Save"
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading products...
        </div>
      }
    >
      <AdminProductsListContent />
    </Suspense>
  );
}
