"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { getMessages, normalizeLocale } from "@/lib/i18n";
import type { StoredOrder } from "@/lib/repos/orders";

const TIMELINE_STEPS = ["confirmed", "packed", "shipped", "delivered"];

export default function AccountOrdersPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const { customer, loading } = useAuth();
  const [orders, setOrders] = useState<StoredOrder[]>([]);
  const [fetching, setFetching] = useState(true);

  const loadOrders = async () => {
    setFetching(true);
    try {
      const res = await fetch("/api/v1/account/orders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders ?? []);
      }
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (customer) {
      loadOrders();
    } else if (!loading) {
      setFetching(false);
    }
  }, [customer, loading]);

  const handleCancel = async (orderId: string) => {
    const res = await fetch(`/api/v1/orders/${orderId}/cancel`, { method: "POST" });
    if (res.ok) {
      await loadOrders();
    }
  };

  if (loading || fetching) {
    return <p className="text-sm text-slate-500">Loading orders...</p>;
  }

  if (!customer) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border bg-white p-10 text-center">
        <p className="font-semibold text-slate-900">
          {messages.account.loginRequired}
        </p>
        <Link
          href={`/${locale}/login`}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white"
        >
          {messages.auth.loginButton}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Link
        href={`/${locale}/account`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{messages.account.title}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {messages.account.orders}
      </h1>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {messages.account.noOrders}
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const canCancel = ["pending_payment", "confirmed", "packed"].includes(
              order.orderStatus
            );
            const activeStepIdx = TIMELINE_STEPS.indexOf(order.orderStatus);

            return (
              <div
                key={order.orderId}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Link
                      href={`/${locale}/orders/${order.orderId}`}
                      className="text-base font-bold text-slate-900 hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {new Date(order.placedAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase text-slate-800">
                      {order.orderStatus}
                    </span>
                    <span className="text-base font-extrabold text-slate-900">
                      ₹{order.totalAmount}
                    </span>
                  </div>
                </div>

                {/* Simple status timeline */}
                {order.orderStatus !== "cancelled" && (
                  <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                    {TIMELINE_STEPS.map((st, idx) => (
                      <div
                        key={st}
                        className={`rounded-lg py-1.5 font-semibold capitalize ${
                          idx <= activeStepIdx
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {st}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-600">
                    {order.items.length} item(s) •{" "}
                    <strong className="uppercase">{order.paymentMethod}</strong> (
                    {order.paymentStatus})
                  </span>
                  <div className="flex gap-2">
                    <Link
                      href={`/${locale}/orders/${order.orderId}`}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Details
                    </Link>
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => handleCancel(order.orderId)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        {messages.account.cancelOrder}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
