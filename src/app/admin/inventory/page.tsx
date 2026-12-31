"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface InventoryRow {
  productId: string;
  productName: string;
  productVariantId: string;
  sku: string;
  variantLabel: string;
  availableStock: number;
  isLowStock: boolean;
}

export default function AdminInventoryPage() {
  const router = useRouter();
  const [rows, setRows] = useState<InventoryRow[]>([]);

  const load = async () => {
    const res = await fetch("/api/v1/admin/inventory", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setRows(data.rows ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const adjust = async (productVariantId: string, delta: number) => {
    const res = await fetch("/api/v1/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productVariantId, delta }),
    });
    if (res.ok) await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory</h1>
        <p className="text-sm text-slate-500">
          Adjust available stock per SKU. Items at or below 10 units are flagged low stock.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="p-3">SKU</th>
              <th className="p-3">Product</th>
              <th className="p-3">Variant</th>
              <th className="p-3">Available</th>
              <th className="p-3 text-right">Quick Adjust</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.productVariantId}>
                <td className="p-3 font-mono text-xs">{r.sku}</td>
                <td className="p-3 font-semibold text-slate-900">
                  {r.productName}
                </td>
                <td className="p-3 text-xs text-slate-600">{r.variantLabel}</td>
                <td className="p-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      r.isLowStock
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {r.availableStock} {r.isLowStock ? "(Low)" : ""}
                  </span>
                </td>
                <td className="p-3 text-right space-x-1.5">
                  <button
                    type="button"
                    onClick={() => adjust(r.productVariantId, -1)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold hover:bg-slate-100"
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    onClick={() => adjust(r.productVariantId, 5)}
                    className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    +5
                  </button>
                  <button
                    type="button"
                    onClick={() => adjust(r.productVariantId, 10)}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    +10
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
