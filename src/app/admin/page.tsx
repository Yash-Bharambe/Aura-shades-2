"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  FileSpreadsheet,
  IndianRupee,
  Package,
  ShoppingBag,
} from "lucide-react";
import type { StoredOrder } from "@/lib/repos/orders";

interface DashboardData {
  kpis: {
    totalOrders: number;
    gmv: number;
    prepaidCount: number;
    codCount: number;
    activeProducts: number;
    lowStockCount: number;
    totalReviews: number;
  };
  recentOrders: StoredOrder[];
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/dashboard", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/admin/login");
          return;
        }
        if (res.ok) setData(await res.json());
      })
      .catch(() => {});
  }, [router]);

  if (!data) {
    return <p className="text-sm text-slate-500">Loading dashboard...</p>;
  }

  const { kpis, recentOrders } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Quick overview of Aura Shades store activity.
          </p>
        </div>

        <Link
          href="/admin/import"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>Bulk Import Excel/CSV</span>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>GMV (excl. cancelled)</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            ₹{kpis.gmv.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Orders</span>
            <Package className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {kpis.totalOrders}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Prepaid: {kpis.prepaidCount} • COD: {kpis.codCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Active Products</span>
            <ShoppingBag className="h-4 w-4 text-slate-700" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {kpis.activeProducts}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Reviews: {kpis.totalReviews}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>Low Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-950">
            {kpis.lowStockCount}
          </p>
          <Link
            href="/admin/inventory"
            className="mt-1 inline-block text-[11px] font-semibold text-amber-800 underline"
          >
            Review inventory →
          </Link>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recent Orders</h2>
          <Link
            href="/admin/orders"
            className="text-xs font-semibold text-amber-700 hover:underline"
          >
            View all →
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <p className="text-sm text-slate-500">No orders placed yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Order</th>
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((o) => (
                  <tr key={o.orderId}>
                    <td className="py-2.5 pr-4 font-bold">{o.orderNumber}</td>
                    <td className="py-2.5 pr-4">
                      {o.shippingAddressSnapshot.recipient}
                    </td>
                    <td className="py-2.5 pr-4 uppercase text-xs">
                      {o.paymentMethod}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase">
                        {o.orderStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-bold">
                      ₹{o.totalAmount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
