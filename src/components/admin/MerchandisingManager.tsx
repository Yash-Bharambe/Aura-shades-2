"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Image as ImageIcon, Tag, Tags } from "lucide-react";
import { BannersTab } from "@/components/admin/merchandising/BannersTab";
import { CategoriesTab } from "@/components/admin/merchandising/CategoriesTab";
import { CouponsTab } from "@/components/admin/merchandising/CouponsTab";
import type { CouponDef } from "@/lib/checkout/coupons";
import type { Banner, Category } from "@/lib/types";

type Tab = "coupons" | "categories" | "banners";

interface Toast {
  id: number;
  type: "success" | "error";
  text: string;
}

export default function MerchandisingManager() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("coupons");
  const [coupons, setCoupons] = useState<CouponDef[]>([]);
  const [usageCounts, setUsageCounts] = useState<Record<string, number>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [productCounts, setProductCounts] = useState<Record<string, number>>({});
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = useCallback((type: "success" | "error", text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [couponRes, categoryRes, bannerRes] = await Promise.all([
        fetch("/api/v1/admin/coupons", { cache: "no-store" }),
        fetch("/api/v1/admin/categories", { cache: "no-store" }),
        fetch("/api/v1/admin/banners", { cache: "no-store" }),
      ]);

      if ([couponRes, categoryRes, bannerRes].some((r) => r.status === 401)) {
        router.push("/admin/login");
        return;
      }

      if (!couponRes.ok || !categoryRes.ok || !bannerRes.ok) {
        setError("Could not load merchandising data.");
        return;
      }

      const [couponData, categoryData, bannerData] = await Promise.all([
        couponRes.json(),
        categoryRes.json(),
        bannerRes.json(),
      ]);

      setCoupons(couponData.coupons ?? []);
      setUsageCounts(couponData.usageCounts ?? {});
      setCategories(categoryData.categories ?? []);
      setProductCounts(categoryData.productCounts ?? {});
      setBanners(bannerData.banners ?? []);
    } catch {
      setError("Network error while loading merchandising data.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const tabs: Array<{ id: Tab; label: string; count: number; icon: typeof Tag }> = [
    { id: "coupons", label: "Coupons", count: coupons.length, icon: Tag },
    { id: "categories", label: "Categories", count: categories.length, icon: Tags },
    { id: "banners", label: "Banners", count: banners.length, icon: ImageIcon },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-950">Merchandising</h1>
        <p className="text-sm text-slate-500">
          Manage promo coupons, storefront categories, and scheduled banners (IST).
        </p>
      </div>

      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="Merchandising sections"
        className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5"
      >
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
                active
                  ? "bg-slate-950 text-amber-400"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active
                    ? "bg-amber-400/20 text-amber-300"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <>
          {tab === "coupons" && (
            <CouponsTab
              coupons={coupons}
              usageCounts={usageCounts}
              onRefresh={load}
              onToast={pushToast}
            />
          )}
          {tab === "categories" && (
            <CategoriesTab
              categories={categories}
              productCounts={productCounts}
              onRefresh={load}
              onToast={pushToast}
            />
          )}
          {tab === "banners" && (
            <BannersTab
              banners={banners}
              onRefresh={load}
              onToast={pushToast}
            />
          )}
        </>
      )}

      {/* Toasts */}
      <div className="fixed right-4 top-20 z-[70] space-y-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`rounded-xl px-4 py-2.5 text-xs font-bold shadow-lg ${
              t.type === "success"
                ? "bg-slate-950 text-amber-400"
                : "bg-rose-600 text-white"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
