"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Copy,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Search,
  Truck,
  X,
} from "lucide-react";
import {
  OrderDetailDrawer,
  type DrawerTab,
} from "@/components/admin/OrderDetailDrawer";
import {
  CANCEL_REASONS,
  filterOrders,
  formatOrderINR,
  formatOrderTimeIST,
  getOrderAnomalies,
  formatOrderAge,
  getOrderStatusClasses,
  getOrderStatusLabel,
  getPaymentStatusClasses,
  isOrderQueueTab,
  matchesOrderQueueTab,
  ORDER_QUEUE_TABS,
  type OrderQueueTab,
} from "@/lib/admin/order-utils";
import type {
  ShipmentActionStatus,
  StoredOrder,
} from "@/lib/repos/orders";

const PAGE_SIZE = 25;

function escapePrintText(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

interface Toast {
  id: number;
  type: "success" | "error";
  text: string;
}

interface BulkResult {
  orderId: string;
  orderNumber: string;
  success: boolean;
  message: string;
}

export default function AdminOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<StoredOrder[]>([]);
  const [variantThumbnails, setVariantThumbnails] = useState<
    Record<string, string>
  >({});
  const [storeContact, setStoreContact] = useState({
    storeDisplayName: "Aura Shades",
    legalBusinessName: "Aura Shades",
    businessAddress: "",
    supportPhone: "",
    refundShippingFeeByDefault: false,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [bulkResults, setBulkResults] = useState<BulkResult[] | null>(null);

  // Filters
  const [q, setQ] = useState("");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeTab, setActiveTab] = useState<OrderQueueTab>("needs_action");
  const [currentPage, setCurrentPage] = useState(1);
  const [urlStateReady, setUrlStateReady] = useState(false);

  // Selection & drawer
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] =
    useState<DrawerTab>("overview");

  // Modals
  const [shipModalOrder, setShipModalOrder] = useState<StoredOrder | null>(null);
  const [shipForm, setShipForm] = useState({
    courierName: "Shiprocket",
    awbNumber: "",
    trackingUrl: "",
    notifyCustomer: true,
  });
  const [bulkShipModal, setBulkShipModal] = useState(false);
  const [bulkShipAwbs, setBulkShipAwbs] = useState<Record<string, string>>({});
  const [cancelModal, setCancelModal] = useState<{
    orders: StoredOrder[];
    isBulk: boolean;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState<string>(CANCEL_REASONS[0].value);

  const pushToast = useCallback((type: "success" | "error", text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/v1/admin/orders", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders ?? []);
        setVariantThumbnails(data.variantThumbnails ?? {});
        setStoreContact({
          storeDisplayName: data.storeContact?.storeDisplayName ?? "Aura Shades",
          legalBusinessName: data.storeContact?.legalBusinessName ?? "Aura Shades",
          businessAddress: data.storeContact?.businessAddress ?? "",
          supportPhone: data.storeContact?.supportPhone ?? "",
          refundShippingFeeByDefault:
            data.storeContact?.refundShippingFeeByDefault ?? false,
        });
      } else {
        const data = await res.json().catch(() => null);
        setLoadError(data?.error?.message ?? "Could not sync orders.");
      }
    } catch {
      setLoadError("Network error. Orders could not be synced.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const readUrlState = () => {
      const params = new URLSearchParams(window.location.search);
      setQ(params.get("q") ?? "");
      setActiveTab(
        isOrderQueueTab(params.get("tab"))
          ? (params.get("tab") as OrderQueueTab)
          : "needs_action"
      );
      setPaymentMethodFilter(params.get("paymentMethod") ?? "");
      setPaymentStatusFilter(params.get("paymentStatus") ?? "");
      setRiskFilter(params.get("issue") ?? "");
      setFromDate(params.get("from") ?? "");
      setToDate(params.get("to") ?? "");
      const page = Number(params.get("page") ?? "1");
      setCurrentPage(
        Number.isInteger(page) && page > 0 ? page : 1
      );
      setDrawerOrderId(params.get("order"));
      setUrlStateReady(true);
    };
    readUrlState();
    window.addEventListener("popstate", readUrlState);
    return () => window.removeEventListener("popstate", readUrlState);
  }, []);

  useEffect(() => {
    if (!urlStateReady) return;
    const url = new URL(window.location.href);
    const params = url.searchParams;
    const values: Record<string, string> = {
      q,
      tab: activeTab,
      paymentMethod: paymentMethodFilter,
      paymentStatus: paymentStatusFilter,
      issue: riskFilter,
      from: fromDate,
      to: toDate,
      page: currentPage > 1 ? String(currentPage) : "",
      order: drawerOrderId ?? "",
    };
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const queryString = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${queryString ? `?${queryString}` : ""}`
    );
  }, [
    activeTab,
    currentPage,
    drawerOrderId,
    fromDate,
    paymentMethodFilter,
    paymentStatusFilter,
    q,
    riskFilter,
    toDate,
    urlStateReady,
  ]);

  const filteredOrders = useMemo(
    () => {
      const byTab = orders.filter((order) =>
        matchesOrderQueueTab(order, activeTab)
      );
      const filtered = filterOrders(byTab, {
        q,
        paymentMethod: paymentMethodFilter,
        paymentStatus: paymentStatusFilter,
        risk: riskFilter,
        from: fromDate,
        to: toDate,
      });
      return filtered.sort((a, b) =>
        activeTab === "needs_action"
          ? a.placedAt.localeCompare(b.placedAt) ||
            a.orderId.localeCompare(b.orderId)
          : b.placedAt.localeCompare(a.placedAt)
      );
    },
    [
      activeTab,
      orders,
      q,
      paymentMethodFilter,
      paymentStatusFilter,
      riskFilter,
      fromDate,
      toDate,
    ]
  );

  useEffect(() => {
    setSelectedIds(new Set());
  }, [
    activeTab,
    fromDate,
    paymentMethodFilter,
    paymentStatusFilter,
    q,
    riskFilter,
    toDate,
  ]);

  const tabCounts = useMemo(
    () =>
      Object.fromEntries(
        ORDER_QUEUE_TABS.map(({ key }) => [
          key,
          orders.filter((order) => matchesOrderQueueTab(order, key)).length,
        ])
      ) as Record<OrderQueueTab, number>,
    [orders]
  );

  const revenueSummary = useMemo(
    () =>
      filteredOrders
        .filter((order) => order.orderStatus !== "cancelled")
        .reduce((sum, order) => sum + Number(order.totalAmount || 0), 0),
    [filteredOrders]
  );

  const resetFilters = () => {
    setQ("");
    setPaymentMethodFilter("");
    setPaymentStatusFilter("");
    setRiskFilter("");
    setFromDate("");
    setToDate("");
    setCurrentPage(1);
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    pushToast("success", `${label} copied`);
  };

  const buildExportUrl = (ids?: string[]) => {
    const params = new URLSearchParams();
    if (ids && ids.length > 0) {
      params.set("ids", ids.join(","));
    } else {
      if (q) params.set("q", q);
      params.set("tab", activeTab);
      if (paymentMethodFilter) params.set("paymentMethod", paymentMethodFilter);
      if (paymentStatusFilter) params.set("paymentStatus", paymentStatusFilter);
      if (riskFilter) params.set("risk", riskFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
    }
    const qs = params.toString();
    return `/api/v1/admin/orders/export${qs ? `?${qs}` : ""}`;
  };

  const printPackingSlips = (targetOrders: StoredOrder[]) => {
    if (targetOrders.length === 0) return;
    const html = targetOrders
      .map(
        (o) => {
          const address = o.shippingAddressSnapshot;
          return `
      <div style="page-break-after:always;padding:24px;font-family:system-ui,sans-serif;border:1px solid #cbd5e1;margin-bottom:16px;">
        <h2 style="margin:0 0 4px;">${escapePrintText(storeContact.legalBusinessName || storeContact.storeDisplayName)} — Packing Slip</h2>
        ${storeContact.businessAddress ? `<p style="margin:0 0 12px;color:#475569;">${escapePrintText(storeContact.businessAddress).replace(/\r?\n/g, "<br/>")}</p>` : ""}
        <p style="margin:0 0 12px;color:#475569;"><strong>Order:</strong> ${escapePrintText(o.orderNumber)} · <strong>${escapePrintText(o.paymentMethod.toUpperCase())}</strong> (${escapePrintText(o.paymentStatus)}) · Total: ${formatOrderINR(o.totalAmount)}</p>
        <p style="margin:0 0 12px;"><strong>Ship To:</strong><br/>${escapePrintText(address.recipient)}<br/>${escapePrintText(address.line1)}${address.line2 ? `, ${escapePrintText(address.line2)}` : ""}<br/>${escapePrintText(address.city)}, ${escapePrintText(address.state)} - ${escapePrintText(address.pincode)}<br/>Phone: +91 ${escapePrintText(address.mobile)}</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead><tr><th style="border-bottom:1px solid #94a3b8;text-align:left;padding:6px;">Item</th><th style="border-bottom:1px solid #94a3b8;text-align:left;padding:6px;">SKU</th><th style="border-bottom:1px solid #94a3b8;text-align:right;padding:6px;">Qty</th></tr></thead>
          <tbody>
            ${o.items
              .map(
                (i) =>
                  `<tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">${escapePrintText(i.productNameSnapshot)}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${escapePrintText(i.skuSnapshot)}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">${i.quantity}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`
        }
      )
      .join("");
    const win = window.open("", "_blank", "width=800,height=600");
    if (!win) {
      pushToast("error", "Pop-up blocked. Allow pop-ups to print packing slips.");
      return;
    }
    win.document.write(`<html><head><title>Packing Slips</title></head><body>${html}<script>window.print();</script></body></html>`);
    win.document.close();
  };

  const printShippingLabels = (targetOrders: StoredOrder[]) => {
    if (targetOrders.length === 0) return;
    const html = targetOrders
      .map(
        (order) => {
          const address = order.shippingAddressSnapshot;
          return `
          <section style="page-break-after:always;padding:24px;font-family:system-ui,sans-serif;border:2px solid #0f172a;margin:12px;">
            <h2 style="margin:0 0 12px;">Aura Shades · Shipping Label</h2>
            <p><strong>To:</strong> ${escapePrintText(address.recipient)}</p>
            <p>${escapePrintText(address.line1)}${address.line2 ? `, ${escapePrintText(address.line2)}` : ""}</p>
            <p>${escapePrintText(address.city)}, ${escapePrintText(address.state)} · ${escapePrintText(address.pincode)}</p>
            <p>Phone: +91 ${escapePrintText(address.mobile)}</p>
            <hr/>
            <p><strong>Order:</strong> ${escapePrintText(order.orderNumber)}</p>
            <p><strong>Courier:</strong> ${escapePrintText(order.courierName || "—")} · <strong>AWB:</strong> ${escapePrintText(order.awbNumber || "—")}</p>
          </section>`
        }
      )
      .join("");
    const win = window.open("", "_blank", "width=800,height=600");
    if (!win) {
      pushToast("error", "Pop-up blocked. Allow pop-ups to print shipping labels.");
      return;
    }
    win.document.write(`<html><head><title>Shipping Labels</title></head><body>${html}<script>window.print();</script></body></html>`);
    win.document.close();
  };

  const printInvoices = (targetOrders: StoredOrder[]) => {
    if (targetOrders.length === 0) return;
    const html = targetOrders
      .map(
        (order) => {
          const address = order.shippingAddressSnapshot;
          return `
          <section style="page-break-after:always;padding:24px;font-family:system-ui,sans-serif;margin:12px;">
            <h1>Aura Shades · Invoice</h1>
            <p><strong>Order:</strong> ${escapePrintText(order.orderNumber)} · ${escapePrintText(formatOrderTimeIST(order.placedAt))}</p>
            <p><strong>Bill to:</strong> ${escapePrintText(address.recipient)}, ${escapePrintText(address.city)}, ${escapePrintText(address.state)} ${escapePrintText(address.pincode)}</p>
            <table style="width:100%;border-collapse:collapse;">
              <thead><tr><th style="text-align:left;border-bottom:1px solid #94a3b8;padding:6px;">Item / SKU</th><th style="text-align:right;border-bottom:1px solid #94a3b8;padding:6px;">Qty</th><th style="text-align:right;border-bottom:1px solid #94a3b8;padding:6px;">Amount</th></tr></thead>
              <tbody>${order.items
                .map(
                  (item) =>
                    `<tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">${escapePrintText(item.productNameSnapshot)} · ${escapePrintText(item.skuSnapshot)}</td><td style="text-align:right;padding:6px;border-bottom:1px solid #e2e8f0;">${item.quantity}</td><td style="text-align:right;padding:6px;border-bottom:1px solid #e2e8f0;">${formatOrderINR(item.lineTotal)}</td></tr>`
                )
                .join("")}</tbody>
            </table>
            <p>Subtotal: ${formatOrderINR(order.subtotalAmount)} · Discount: ${formatOrderINR(order.discountAmount)} · Shipping: ${formatOrderINR(order.shippingFee)} · Tax: ${formatOrderINR(order.taxAmount)}</p>
            <h2>Total: ${formatOrderINR(order.totalAmount)}</h2>
            <p>Payment: ${escapePrintText(order.paymentMethod.toUpperCase())} · ${escapePrintText(order.paymentStatus.toUpperCase())}</p>
          </section>`
        }
      )
      .join("");
    const win = window.open("", "_blank", "width=800,height=600");
    if (!win) {
      pushToast("error", "Pop-up blocked. Allow pop-ups to print invoices.");
      return;
    }
    win.document.write(`<html><head><title>Invoices</title></head><body>${html}<script>window.print();</script></body></html>`);
    win.document.close();
  };

  // Optimistic status update with rollback
  const runStatusUpdate = async (
    order: StoredOrder,
    nextStatus: StoredOrder["orderStatus"],
    extra: Record<string, unknown> = {}
  ) => {
    const previousOrders = orders;
    setOrders((curr) =>
      curr.map((o) =>
        o.orderId === order.orderId
          ? {
              ...o,
              orderStatus: nextStatus,
              paymentStatus:
                nextStatus === "delivered" && o.paymentMethod === "cod"
                  ? "paid"
                  : o.paymentStatus,
            }
          : o
      )
    );

    try {
      const res = await fetch(`/api/v1/admin/orders/${order.orderId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          expectedUpdatedAt: order.updatedAt,
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrders(previousOrders);
        pushToast("error", data?.error?.message ?? "Status update failed.");
        if (res.status === 409 || res.status === 428 || res.status === 503) {
          await load();
        }
        return;
      }
      const updated = data.order as StoredOrder;
      setOrders((curr) =>
        curr.map((o) => (o.orderId === updated.orderId ? updated : o))
      );
      pushToast(
        "success",
        `${order.orderNumber} moved to ${getOrderStatusLabel(nextStatus)}`
      );
    } catch {
      setOrders(previousOrders);
      pushToast("error", "Network error — rolled back change.");
    }
  };

  const handleShipmentStatus = async (
    order: StoredOrder,
    shipmentStatus: ShipmentActionStatus,
    note?: string
  ) => {
    try {
      const res = await fetch(
        `/api/v1/admin/orders/${order.orderId}/shipment-status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: shipmentStatus,
            note,
            expectedUpdatedAt: order.updatedAt,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data?.error?.message ?? "Shipment update failed.");
        if (res.status === 409) await load();
        return;
      }
      const updated = data.order as StoredOrder;
      setOrders((current) =>
        current.map((item) =>
          item.orderId === updated.orderId ? updated : item
        )
      );
      pushToast(
        "success",
        `Local shipment status updated to ${shipmentStatus.replace(/_/g, " ")}.`
      );
    } catch {
      pushToast("error", "Network error. Shipment status was not updated.");
    }
  };

  const triggerOrderAction = (
    order: StoredOrder,
    action: "confirm" | "pack" | "ship" | "deliver" | "rto" | "cancel"
  ) => {
    if (action === "confirm") {
      if (
        (order.paymentMethod === "prepaid" && order.paymentStatus === "paid") ||
        (order.paymentMethod === "cod" &&
          order.codVerification?.result === "verified")
      ) {
        runStatusUpdate(order, "confirmed");
      } else {
        openOrder(order.orderId);
      }
    } else if (action === "pack") {
      runStatusUpdate(order, "packed");
    } else if (action === "ship") {
      setShipForm({
        courierName: "Shiprocket",
        awbNumber: order.awbNumber || "",
        trackingUrl: order.trackingUrl || "",
        notifyCustomer: true,
      });
      setShipModalOrder(order);
    } else if (action === "deliver") {
      handleShipmentStatus(order, "delivered");
    } else if (action === "rto") {
      handleShipmentStatus(order, "rto_delivered");
    } else if (action === "cancel") {
      if (
        order.orderStatus === "cancelled" &&
        order.restockStatus === "pending"
      ) {
        runStatusUpdate(order, "cancelled");
        return;
      }
      setCancelReason(CANCEL_REASONS[0].value);
      setCancelModal({ orders: [order], isBulk: false });
    }
  };

  const handleCodVerification = async (
    orderId: string,
    result: "verified" | "failed",
    channel: "phone" | "message",
    note: string
  ) => {
    const order = orders.find((item) => item.orderId === orderId);
    if (!order) return;
    try {
      const res = await fetch(
        `/api/v1/admin/orders/${orderId}/cod-verification`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            result,
            channel,
            note,
            expectedUpdatedAt: order.updatedAt,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data?.error?.message ?? "COD verification failed.");
        if (res.status === 409) await load();
        return;
      }
      const updated = data.order as StoredOrder;
      setOrders((current) =>
        current.map((item) => (item.orderId === orderId ? updated : item))
      );
      pushToast("success", `COD verification recorded as ${result}.`);
    } catch {
      pushToast("error", "Network error. COD verification was not recorded.");
    }
  };

  const handleReturnInspection = async (
    orderId: string,
    result: "restock" | "do_not_restock",
    confirmLegacyRestock: boolean
  ) => {
    const order = orders.find((item) => item.orderId === orderId);
    if (!order) return;
    try {
      const res = await fetch(
        `/api/v1/admin/orders/${orderId}/returns/inspection`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            result,
            expectedUpdatedAt: order.updatedAt,
            confirmLegacyRestock,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data?.error?.message ?? "Return inspection failed.");
        if (res.status === 409 || res.status === 503) await load();
        return;
      }
      const updated = data.order as StoredOrder;
      setOrders((current) =>
        current.map((item) => (item.orderId === orderId ? updated : item))
      );
      pushToast(
        "success",
        result === "restock"
          ? "Return inspected and stock restored."
          : "Return inspection recorded; items not restocked."
      );
    } catch {
      pushToast("error", "Network error. Return inspection was not recorded.");
    }
  };

  const handleSaveNotes = async (orderId: string, staffNotes: string) => {
    const order = orders.find((item) => item.orderId === orderId);
    if (!order) return;
    try {
      const res = await fetch(`/api/v1/admin/orders/${orderId}/notes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffNotes, expectedUpdatedAt: order.updatedAt }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data?.error?.message ?? "Could not save note.");
        if (res.status === 409 || res.status === 428) await load();
        return;
      }
      const updated = data.order as StoredOrder;
      setOrders((curr) =>
        curr.map((o) => (o.orderId === updated.orderId ? updated : o))
      );
      pushToast("success", "Staff note saved");
    } catch {
      pushToast("error", "Network error. Staff note was not saved.");
    }
  };

  const handleBulkAction = async (
    action: "confirm" | "pack" | "ship" | "cancel",
    reason?: string,
    shipments?: Record<string, { courierName: string; awbNumber: string }>
  ) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const res = await fetch("/api/v1/admin/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderIds: ids,
          action,
          cancelReason: reason,
          shipments,
          expectedVersions: orders
            .filter((order) => ids.includes(order.orderId))
            .reduce<Record<string, string>>((versions, order) => {
              versions[order.orderId] = order.updatedAt;
              return versions;
            }, {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data?.error?.message ?? "Bulk action failed.");
        return;
      }
      setBulkResults(data.results ?? []);
      pushToast(
        data.failedCount ? "error" : "success",
        `Bulk action: ${data.updatedCount} succeeded, ${data.failedCount ?? 0} failed.`
      );
      setSelectedIds(new Set());
      await load();
    } catch {
      pushToast("error", "Network error during bulk action.");
    }
  };

  const toggleSelect = (orderId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const pageCount = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const pageOrders = filteredOrders.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  const allVisibleSelected =
    pageOrders.length > 0 &&
    pageOrders.every((o) => selectedIds.has(o.orderId));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((current) => {
        const next = new Set(current);
        pageOrders.forEach((order) => next.delete(order.orderId));
        return next;
      });
    } else {
      setSelectedIds((current) => {
        const next = new Set(current);
        pageOrders.forEach((order) => next.add(order.orderId));
        return next;
      });
    }
  };

  const openOrder = (orderId: string, tab: DrawerTab = "overview") => {
    const url = new URL(window.location.href);
    url.searchParams.set("order", orderId);
    window.history.pushState(window.history.state, "", `${url.pathname}${url.search}`);
    setDrawerInitialTab(tab);
    setDrawerOrderId(orderId);
  };

  const closeOrder = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("order");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}`
    );
    setDrawerOrderId(null);
  };

  const drawerOrder =
    orders.find((o) => o.orderId === drawerOrderId) ?? null;
  const selectedOrdersList = orders.filter((o) => selectedIds.has(o.orderId));
  const hasFilters = Boolean(
    q ||
      paymentMethodFilter ||
      paymentStatusFilter ||
      riskFilter ||
      fromDate ||
      toDate
  );

  return (
    <div className="space-y-5 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Orders Queue</h1>
          <p className="text-sm text-slate-500">
            Fulfillment guardrails: Confirm → Pack → Ship (AWB) → Deliver / RTO.
          </p>
          <p className="mt-1 text-[11px] font-semibold text-amber-800">
            Mock mode · orders and shipment events are stored locally; no live Razorpay or Shiprocket calls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={
              selectedIds.size > 0
                ? buildExportUrl(Array.from(selectedIds))
                : buildExportUrl()
            }
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-950 px-4 text-xs font-bold text-amber-400 hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            <span>
              {selectedIds.size > 0
                ? `Export Selected (${selectedIds.size})`
                : `Export Filtered (${filteredOrders.length})`}
            </span>
          </a>
        </div>
      </div>

      {bulkResults && (
        <section
          aria-label="Bulk action results"
          className="rounded-2xl border border-slate-200 bg-white p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-950">
              Bulk action results
            </h2>
            <button
              type="button"
              onClick={() => setBulkResults(null)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
              aria-label="Dismiss bulk results"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {bulkResults.map((result) => (
              <li
                key={result.orderId}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span className="font-mono font-bold text-slate-800">
                  {result.orderNumber}
                </span>
                <span
                  className={
                    result.success ? "text-emerald-700" : "text-rose-700"
                  }
                >
                  {result.success ? "Succeeded" : "Failed"} — {result.message}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-3">
        <div
          role="tablist"
          aria-label="Order queues"
          className="flex gap-2 overflow-x-auto pb-2"
        >
          {ORDER_QUEUE_TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => {
                setActiveTab(key);
                setCurrentPage(1);
              }}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-bold transition ${
                activeTab === key
                  ? "bg-slate-950 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  activeTab === key
                    ? "bg-amber-400 text-slate-950"
                    : "bg-white text-slate-700"
                }`}
              >
                {tabCounts[key]}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
          <span className="font-semibold text-slate-600">
            {filteredOrders.length} order(s) in this view
          </span>
          <span className="text-slate-600">
            Order value (excluding cancelled; includes all payment states):{" "}
            <strong className="text-slate-950">
              {formatOrderINR(revenueSummary)}
            </strong>
          </span>
        </div>
      </div>

      {/* 2. Search, Filter & Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <div className="relative min-w-[250px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Order #, name, phone, pincode, AWB..."
              aria-label="Search orders"
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-slate-950 focus:bg-white"
            />
          </div>

          <select
            value={paymentMethodFilter}
            aria-label="Filter by payment method"
            onChange={(e) => setPaymentMethodFilter(e.target.value)}
            className="min-h-[40px] min-w-[145px] shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium"
          >
            <option value="">All methods</option>
            <option value="prepaid">PREPAID</option>
            <option value="cod">COD</option>
          </select>

          <select
            value={paymentStatusFilter}
            aria-label="Filter by payment status"
            onChange={(e) => setPaymentStatusFilter(e.target.value)}
            className="min-h-[40px] min-w-[165px] shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium"
          >
            <option value="">All payment status</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>

          <select
            value={riskFilter}
            aria-label="Filter by issue"
            onChange={(e) => setRiskFilter(e.target.value)}
            className="min-h-[40px] min-w-[175px] shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium"
          >
            <option value="">All issues</option>
            <option value="any">Any flag</option>
            <option value="refund_needed">Refund review needed</option>
            <option value="cod_failed">COD failed</option>
            <option value="pending_prepaid">Unverified prepaid</option>
            <option value="high_value">High value (₹3,000+)</option>
            <option value="address_check">Check address</option>
            <option value="ndr">Delivery exception (NDR)</option>
            <option value="return_inspection">Return/restock inspection</option>
          </select>
          <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-slate-600">
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="min-h-[40px] min-w-[145px] rounded-lg border border-slate-300 px-2 text-xs"
            />
          </label>
          <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-slate-600">
            <span>To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="min-h-[40px] min-w-[145px] rounded-lg border border-slate-300 px-2 text-xs"
            />
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap px-2 font-bold text-amber-700 hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Queue Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 p-6 text-sm"
          >
            <div>
              <p className="font-bold text-rose-800">Order sync failed</p>
              <p className="mt-1 text-slate-600">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={load}
              className="min-h-[38px] rounded-xl bg-slate-950 px-4 text-xs font-bold text-white"
            >
              Retry sync
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-bold text-slate-900">
              {hasFilters
                ? "No orders match your filters"
                : "No orders in this queue"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {hasFilters
                ? "Try adjusting your search or date range."
                : "Orders will appear here when they reach this stage."}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[38px] items-center rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1180px] text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="w-10 p-3">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all orders on this page"
                        className="h-4 w-4 accent-slate-950"
                      />
                    </th>
                    <th className="p-3">Order / age</th>
                    <th className="p-3">Customer / city</th>
                    <th className="p-3">Items</th>
                    <th className="p-3">Payment</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Issue</th>
                    <th className="p-3 text-right">Next action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageOrders.map((order) => {
                    const anomalies = getOrderAnomalies(order);
                    const actionLabel =
                      order.orderStatus === "pending_payment"
                        ? order.paymentMethod === "cod"
                          ? "Verify COD"
                          : order.paymentStatus === "paid"
                          ? "Confirm"
                          : "Review payment"
                        : order.orderStatus === "confirmed"
                        ? "Pack"
                        : order.orderStatus === "packed"
                        ? "Book shipment"
                        : order.orderStatus === "shipped"
                        ? "Update delivery"
                        : (order.orderStatus === "cancelled" ||
                            order.orderStatus === "returned") &&
                          order.paymentMethod === "prepaid" &&
                          (order.paymentStatus === "paid" ||
                            order.paymentStatus === "partially_refunded")
                        ? "Review refund"
                        : order.orderStatus === "returned"
                        ? "Inspect return"
                        : "View";
                    const openOnly =
                      actionLabel === "Verify COD" ||
                      actionLabel === "Review payment" ||
                      actionLabel === "Update delivery" ||
                      actionLabel === "Review refund" ||
                      actionLabel === "Inspect return" ||
                      actionLabel === "View";
                    return (
                      <tr
                        key={order.orderId}
                        className={`transition hover:bg-slate-50 ${
                          selectedIds.has(order.orderId) ? "bg-amber-50/50" : ""
                        }`}
                      >
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(order.orderId)}
                            onChange={() => toggleSelect(order.orderId)}
                            aria-label={`Select order ${order.orderNumber}`}
                            className="h-4 w-4 accent-slate-950"
                          />
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openOrder(order.orderId)}
                              className="font-mono font-bold text-slate-950 hover:underline"
                            >
                              {order.orderNumber}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(order.orderNumber, "Order ID")}
                              aria-label={`Copy ${order.orderNumber}`}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {formatOrderAge(order.placedAt)} · {formatOrderTimeIST(order.placedAt)}
                          </p>
                        </td>
                        <td className="p-3">
                          <p className="font-semibold text-slate-900">
                            {order.shippingAddressSnapshot.recipient}
                          </p>
                          <p className="text-xs text-slate-500">
                            {order.shippingAddressSnapshot.city},{" "}
                            {order.shippingAddressSnapshot.state}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {order.shippingAddressSnapshot.mobile}
                          </p>
                        </td>
                        <td className="max-w-[220px] p-3">
                          <p className="font-semibold text-slate-800">
                            {order.items.length} item(s)
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {order.items.map((item) => item.productNameSnapshot).join(", ")}
                          </p>
                        </td>
                        <td className="p-3 text-xs">
                          <span className="font-bold uppercase text-slate-900">
                            {order.paymentMethod}
                          </span>
                          <div className="mt-1">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getPaymentStatusClasses(
                                order.paymentStatus
                              )}`}
                            >
                              {order.paymentStatus}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 font-bold text-slate-950">
                          {formatOrderINR(order.totalAmount)}
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getOrderStatusClasses(
                              order.orderStatus
                            )}`}
                          >
                            {getOrderStatusLabel(order.orderStatus)}
                          </span>
                          {order.awbNumber && (
                            <p className="mt-1 font-mono text-[10px] text-slate-500">
                              AWB {order.awbNumber}
                            </p>
                          )}
                        </td>
                        <td className="p-3">
                          {anomalies.length ? (
                            <div
                              title={anomalies.map((item) => item.label).join(", ")}
                              aria-label={`Issues: ${anomalies
                                .map((item) => item.label)
                                .join(", ")}`}
                              tabIndex={0}
                              className="flex max-w-[180px] items-center gap-1 rounded-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                            >
                              <span
                                className={`inline-flex min-w-0 items-center gap-1 truncate rounded-full px-2 py-1 text-[10px] font-bold ${
                                  anomalies[0].severity === "danger"
                                    ? "bg-rose-100 text-rose-700"
                                    : anomalies[0].severity === "warning"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate">
                                  {anomalies[0].label}
                                </span>
                              </span>
                              {anomalies.length > 1 && (
                                <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-1 text-[10px] font-bold text-slate-700">
                                  +{anomalies.length - 1}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">None</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          {actionLabel === "Review refund" ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openOrder(order.orderId, "overview")}
                                aria-label="View order"
                                title="View order"
                                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#D0C4BE] bg-white text-[#1F1B17] hover:bg-[#FFF8F5]"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openOrder(order.orderId, "refunds")}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1E1B19] px-3 text-xs font-bold text-white hover:bg-[#332E2A]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Review refund
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                openOnly
                                  ? openOrder(order.orderId, "overview")
                                  : triggerOrderAction(
                                      order,
                                      order.orderStatus === "pending_payment"
                                        ? "confirm"
                                        : order.orderStatus === "confirmed"
                                        ? "pack"
                                        : "ship"
                                    )
                              }
                              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold ${
                                actionLabel === "View"
                                  ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                                  : "bg-slate-950 text-amber-300 hover:bg-slate-800"
                              }`}
                            >
                              {actionLabel}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-slate-100 md:hidden">
              {pageOrders.map((order) => (
                <article key={order.orderId} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <button
                        type="button"
                        onClick={() => openOrder(order.orderId)}
                        className="font-mono text-sm font-bold text-slate-950"
                      >
                        {order.orderNumber}
                      </button>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatOrderAge(order.placedAt)} · {formatOrderTimeIST(order.placedAt)}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(order.orderId)}
                      onChange={() => toggleSelect(order.orderId)}
                      aria-label={`Select order ${order.orderNumber}`}
                      className="mt-1 h-4 w-4 accent-slate-950"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {order.shippingAddressSnapshot.recipient}
                      </p>
                      <p className="text-xs text-slate-500">
                        {order.shippingAddressSnapshot.city},{" "}
                        {order.shippingAddressSnapshot.state} ·{" "}
                        {order.shippingAddressSnapshot.pincode}
                      </p>
                    </div>
                    <p className="font-bold text-slate-950">
                      {formatOrderINR(order.totalAmount)}
                    </p>
                  </div>
                  <p className="text-xs text-slate-600">
                    {order.items.length} item(s):{" "}
                    {order.items.map((item) => item.productNameSnapshot).join(", ")}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase text-slate-700">
                      {order.paymentMethod} · {order.paymentStatus}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${getOrderStatusClasses(
                        order.orderStatus
                      )}`}
                    >
                      {getOrderStatusLabel(order.orderStatus)}
                    </span>
                  </div>
                  {order.paymentMethod === "prepaid" &&
                  (order.paymentStatus === "paid" ||
                    order.paymentStatus === "partially_refunded") &&
                  (order.orderStatus === "cancelled" ||
                    order.orderStatus === "returned") ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openOrder(order.orderId, "overview")}
                        aria-label="View order"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#D0C4BE] bg-white text-[#1F1B17]"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openOrder(order.orderId, "refunds")}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1E1B19] text-xs font-bold text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Review refund
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openOrder(order.orderId, "overview")}
                      className="min-h-[40px] w-full rounded-xl bg-slate-950 text-xs font-bold text-amber-300"
                    >
                      Open order details
                    </button>
                  )}
                </article>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-3 text-xs">
              <span className="text-slate-600">
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filteredOrders.length)} of{" "}
                {filteredOrders.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  className="min-h-[36px] rounded-lg border border-slate-300 px-3 font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <span aria-live="polite">
                  Page {currentPage} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() =>
                    setCurrentPage((page) => Math.min(pageCount, page + 1))
                  }
                  className="min-h-[36px] rounded-lg border border-slate-300 px-3 font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 5. Sticky Bulk Actions Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-700 bg-slate-950 px-4 py-3 text-white shadow-2xl">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-amber-400">
              {selectedIds.size} order(s) selected
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleBulkAction("confirm")}
                className="min-h-[36px] rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Batch Confirm
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction("pack")}
                className="min-h-[36px] rounded-lg bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-500"
              >
                Batch Pack
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkShipAwbs({});
                  setBulkShipModal(true);
                }}
                className="min-h-[36px] rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500"
              >
                Book shipments
              </button>
              <button
                type="button"
                onClick={() => printPackingSlips(selectedOrdersList)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Slips
              </button>
              <button
                type="button"
                onClick={() => printShippingLabels(selectedOrdersList)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print labels
              </button>
              <button
                type="button"
                onClick={() => printInvoices(selectedOrdersList)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print invoices
              </button>
              <a
                href={buildExportUrl(Array.from(selectedIds))}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-600 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </a>
              <button
                type="button"
                onClick={() => {
                  setCancelReason(CANCEL_REASONS[0].value);
                  setCancelModal({ orders: selectedOrdersList, isBulk: true });
                }}
                className="min-h-[36px] rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-500"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Slide-Over Order Detail Drawer */}
      <OrderDetailDrawer
        order={drawerOrder}
        initialTab={drawerInitialTab}
        variantThumbnails={variantThumbnails}
        storeDisplayName={storeContact.storeDisplayName}
        supportPhone={storeContact.supportPhone}
        refundShippingFeeByDefault={storeContact.refundShippingFeeByDefault}
        onClose={closeOrder}
        onOrderUpdated={(updated) =>
          setOrders((curr) =>
            curr.map((o) => (o.orderId === updated.orderId ? updated : o))
          )
        }
        onToast={pushToast}
        onSaveNotes={handleSaveNotes}
        onCopy={handleCopy}
        onPrintSlip={printPackingSlips}
        onCodVerification={handleCodVerification}
        onReturnInspection={handleReturnInspection}
        onUpdateShipmentStatus={handleShipmentStatus}
        onAction={triggerOrderAction}
      />

      {/* Ship Modal (Courier / AWB / Notify) */}
      {shipModalOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const target = shipModalOrder;
              setShipModalOrder(null);
              runStatusUpdate(target, "shipped", shipForm);
            }}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-950">
                <Truck className="h-5 w-5 text-indigo-600" />
                <h3 className="text-lg font-bold">
                  Book shipment · {shipModalOrder.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShipModalOrder(null)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              Local mock workflow only. This does not create a Shiprocket booking or send a customer notification.
            </p>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Courier partner
              </span>
              <input
                value={shipForm.courierName}
                readOnly
                className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                AWB / Tracking number
              </span>
              <input
                value={shipForm.awbNumber}
                onChange={(e) =>
                  setShipForm({ ...shipForm, awbNumber: e.target.value })
                }
                placeholder="e.g., SR123456789"
                required
                className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 font-mono text-sm"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={shipForm.notifyCustomer}
                onChange={(e) =>
                  setShipForm({ ...shipForm, notifyCustomer: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-600"
              />
              <span>Record notification requested (not sent in mock)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShipModalOrder(null)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500"
              >
                Save booking details
              </button>
            </div>
          </form>
        </div>
      )}

      {bulkShipModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const shipments: Record<
                string,
                { courierName: string; awbNumber: string }
              > = {};
              selectedOrdersList
                .filter((order) => order.orderStatus === "packed")
                .forEach((order) => {
                  shipments[order.orderId] = {
                    courierName: "Shiprocket",
                    awbNumber: bulkShipAwbs[order.orderId]?.trim() ?? "",
                  };
                });
              setBulkShipModal(false);
              void handleBulkAction("ship", undefined, shipments);
            }}
            className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-950">
                Book selected shipments
              </h3>
              <button
                type="button"
                onClick={() => setBulkShipModal(false)}
                aria-label="Close bulk shipment booking"
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              Local mock only. No Shiprocket booking is created. Only packed orders with an AWB will be updated; the result list will explain failures.
            </p>
            <label className="block text-xs font-semibold text-slate-700">
              Courier
              <input
                value="Shiprocket"
                readOnly
                className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm"
              />
            </label>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {selectedOrdersList.map((order) => (
                <label
                  key={order.orderId}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
                >
                  <span>
                    <strong className="font-mono">{order.orderNumber}</strong>
                    <span className="ml-2 text-slate-500">
                      {order.orderStatus === "packed"
                        ? "Packed · AWB required"
                        : `Not eligible (${getOrderStatusLabel(order.orderStatus)})`}
                    </span>
                  </span>
                  {order.orderStatus === "packed" && (
                    <input
                      value={bulkShipAwbs[order.orderId] ?? ""}
                      required
                      onChange={(event) =>
                        setBulkShipAwbs((current) => ({
                          ...current,
                          [order.orderId]: event.target.value,
                        }))
                      }
                      aria-label={`AWB for ${order.orderNumber}`}
                      placeholder="AWB / tracking number"
                      className="min-h-[36px] w-full rounded-lg border border-slate-300 px-2 font-mono sm:w-64"
                    />
                  )}
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkShipModal(false)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500"
              >
                Save booking details
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel Modal (Single & Bulk) */}
      {cancelModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-950">
              Cancel{" "}
              {cancelModal.isBulk
                ? `${cancelModal.orders.length} order(s)`
                : cancelModal.orders[0]?.orderNumber}
            </h3>

            {cancelModal.orders.some(
              (o) => o.paymentMethod === "prepaid" && o.paymentStatus === "paid"
            ) && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                Includes paid PREPAID order(s) — they will be automatically flagged for refund review.
              </div>
            )}

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Cancellation reason *
              </span>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            {!cancelModal.isBulk && (
              <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
                Eligible cancelled items are restocked once. The order will show a pending task if restock cannot finish.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModal(null)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700"
              >
                Keep order
              </button>
              <button
                type="button"
                onClick={() => {
                  const ctx = cancelModal;
                  setCancelModal(null);
                  if (ctx.isBulk) {
                    handleBulkAction("cancel", cancelReason);
                  } else if (ctx.orders[0]) {
                    runStatusUpdate(ctx.orders[0], "cancelled", {
                      cancelReason,
                    });
                  }
                }}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500"
              >
                Confirm cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Stack */}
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
