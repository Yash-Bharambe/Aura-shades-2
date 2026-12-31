"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import type { StoredOrder } from "@/lib/repos/orders";

export default function AdminOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<StoredOrder[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch("/api/v1/admin/orders", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (orderId: string, status: string) => {
    setError(null);
    const res = await fetch(`/api/v1/admin/orders/${orderId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? "Status update failed.");
      return;
    }
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Orders Queue</h1>
          <p className="text-sm text-slate-500">
            Advance orders cleanly: confirmed → packed → shipped → delivered.
          </p>
        </div>

        <a
          href="/api/v1/admin/orders/export"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800"
        >
          <Download className="h-4 w-4" />
          <span>Export CSV</span>
        </a>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Total</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Next Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-500">
                  No orders yet.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.orderId}>
                  <td className="p-3">
                    <p className="font-bold">{o.orderNumber}</p>
                    <p className="text-[11px] text-slate-500">
                      {o.items.length} item(s)
                    </p>
                  </td>
                  <td className="p-3">
                    <p className="font-medium">
                      {o.shippingAddressSnapshot.recipient}
                    </p>
                    <p className="text-xs text-slate-500">
                      {o.shippingAddressSnapshot.city},{" "}
                      {o.shippingAddressSnapshot.state}
                    </p>
                  </td>
                  <td className="p-3 text-xs">
                    <span className="font-bold uppercase">{o.paymentMethod}</span>
                    <br />
                    <span className="text-slate-500">{o.paymentStatus}</span>
                  </td>
                  <td className="p-3 font-bold">₹{o.totalAmount}</td>
                  <td className="p-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase">
                      {o.orderStatus}
                    </span>
                  </td>
                  <td className="p-3 text-right space-x-1.5">
                    {o.orderStatus === "pending_payment" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(o.orderId, "confirmed")}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        Confirm
                      </button>
                    )}
                    {o.orderStatus === "confirmed" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(o.orderId, "packed")}
                        className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        Pack
                      </button>
                    )}
                    {o.orderStatus === "packed" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(o.orderId, "shipped")}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        Ship
                      </button>
                    )}
                    {o.orderStatus === "shipped" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(o.orderId, "delivered")}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        Deliver
                      </button>
                    )}
                    {["pending_payment", "confirmed", "packed"].includes(
                      o.orderStatus
                    ) && (
                      <button
                        type="button"
                        onClick={() => updateStatus(o.orderId, "cancelled")}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700"
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
