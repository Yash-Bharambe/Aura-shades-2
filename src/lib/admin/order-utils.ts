import type { StoredOrder } from "@/lib/repos/orders";

export const HIGH_VALUE_THRESHOLD = 3000;

export const CANCEL_REASONS = [
  { value: "customer_request", label: "Customer request" },
  { value: "address_rto", label: "Address issue / RTO risk" },
  { value: "stockout", label: "Out of stock" },
  { value: "abandoned_payment", label: "Abandoned / unverified payment" },
] as const;

export type RiskFlag =
  | "refund_needed"
  | "cod_failed"
  | "pending_prepaid"
  | "high_value"
  | "address_check"
  | "ndr"
  | "return_inspection";

export interface AnomalyInfo {
  flag: RiskFlag;
  label: string;
  severity: "danger" | "warning" | "info";
}

export const ORDER_QUEUE_TABS = [
  { key: "needs_action", label: "Needs action" },
  { key: "to_confirm", label: "To confirm" },
  { key: "to_pack", label: "To pack" },
  { key: "ready_to_ship", label: "Ready to ship" },
  { key: "in_transit", label: "In transit" },
  { key: "delivered", label: "Delivered" },
  { key: "rto_returns", label: "RTO / Returns" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
] as const;

export type OrderQueueTab = (typeof ORDER_QUEUE_TABS)[number]["key"];

export function isOrderQueueTab(value: string | null): value is OrderQueueTab {
  return ORDER_QUEUE_TABS.some((tab) => tab.key === value);
}

function hasOutstandingRefund(order: StoredOrder): boolean {
  if (order.refundStatus === "completed") return false;
  if (
    order.refundStatus === "pending" ||
    order.refundStatus === "processing" ||
    order.refundStatus === "failed"
  ) {
    return true;
  }
  if (order.paymentStatus === "refunded") return false;
  return (
    order.refundReviewRequired === true ||
    (["cancelled", "returned"].includes(order.orderStatus) &&
      order.paymentMethod === "prepaid" &&
      ["paid", "partially_refunded"].includes(order.paymentStatus))
  );
}

export function getOrderAnomalies(order: StoredOrder): AnomalyInfo[] {
  const anomalies: AnomalyInfo[] = [];

  if (hasOutstandingRefund(order)) {
    anomalies.push({
      flag: "refund_needed",
      label: "Refund review needed",
      severity: "danger",
    });
  }

  if (
    order.paymentMethod === "cod" &&
    order.paymentStatus === "failed" &&
    order.orderStatus !== "cancelled" &&
    order.orderStatus !== "returned"
  ) {
    anomalies.push({
      flag: "cod_failed",
      label: "COD payment failed",
      severity: "warning",
    });
  }

  if (
    order.orderStatus === "pending_payment" &&
    order.paymentMethod === "prepaid" &&
    order.paymentStatus !== "paid"
  ) {
    anomalies.push({
      flag: "pending_prepaid",
      label: "Payment not captured",
      severity: "warning",
    });
  }

  if (order.shipmentException?.type === "ndr") {
    anomalies.push({
      flag: "ndr",
      label: "Delivery exception (NDR)",
      severity: "danger",
    });
  }

  if (
    order.orderStatus === "returned" &&
    order.returnInspection?.status !== "completed"
  ) {
    anomalies.push({
      flag: "return_inspection",
      label: "Return inspection required",
      severity: "warning",
    });
  }

  if (order.restockStatus === "pending") {
    anomalies.push({
      flag: "return_inspection",
      label: "Restock pending",
      severity: "warning",
    });
  }

  if (Number(order.totalAmount) >= HIGH_VALUE_THRESHOLD) {
    anomalies.push({
      flag: "high_value",
      label: "High value",
      severity: "info",
    });
  }

  const addr = order.shippingAddressSnapshot;
  const pinRepeated = /^(\d)\1{5}$/.test((addr.pincode ?? "").trim());
  const shortLine =
    (addr.line1 ?? "").trim().length < 5 || (addr.city ?? "").trim().length < 3;
  if (pinRepeated || shortLine) {
    anomalies.push({
      flag: "address_check",
      label: "Check address",
      severity: "warning",
    });
  }

  return anomalies;
}

export function isOrderNeedsAction(order: StoredOrder): boolean {
  if (hasOutstandingRefund(order)) return true;
  if (order.restockStatus === "pending") return true;
  if (
    order.orderStatus === "pending_payment" ||
    order.orderStatus === "confirmed" ||
    order.orderStatus === "packed"
  ) {
    return true;
  }
  if (order.orderStatus === "cancelled" || order.orderStatus === "delivered") {
    return false;
  }
  if (order.orderStatus === "returned") {
    return order.returnInspection?.status !== "completed";
  }
  return (
    order.shipmentException?.type === "ndr" ||
    order.shipmentStatus === "packed" ||
    getOrderAnomalies(order).some((anomaly) => anomaly.severity !== "info")
  );
}

export function matchesOrderQueueTab(
  order: StoredOrder,
  tab: OrderQueueTab
): boolean {
  switch (tab) {
    case "needs_action":
      return isOrderNeedsAction(order);
    case "to_confirm":
      return (
        order.orderStatus === "pending_payment" &&
        (order.paymentMethod === "cod" || order.paymentStatus === "paid")
      );
    case "to_pack":
      return order.orderStatus === "confirmed";
    case "ready_to_ship":
      return order.orderStatus === "packed";
    case "in_transit":
      return (
        order.orderStatus === "shipped" &&
        (order.shipmentStatus === "picked_up" ||
          order.shipmentStatus === "in_transit" ||
          order.shipmentStatus === "out_for_delivery" ||
          order.shipmentStatus === undefined)
      );
    case "delivered":
      return order.orderStatus === "delivered";
    case "rto_returns":
      return (
        order.orderStatus === "returned" ||
        order.shipmentException?.type === "ndr" ||
        order.shipmentStatus === "rto_initiated" ||
        order.shipmentStatus === "rto_delivered"
      );
    case "cancelled":
      return order.orderStatus === "cancelled";
    case "all":
      return true;
  }
}

export function formatOrderAge(iso: string, now = Date.now()): string {
  const placedAt = new Date(iso).getTime();
  if (!Number.isFinite(placedAt)) return "—";
  const minutes = Math.max(0, Math.floor((now - placedAt) / 60_000));
  const days = Math.floor(minutes / 1440);
  if (days > 0) {
    const hours = Math.floor((minutes % 1440) / 60);
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h` : `${minutes}m`;
}

export function formatOrderINR(amount: string | number): string {
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(num)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatOrderTimeIST(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getOrderStatusLabel(status: StoredOrder["orderStatus"]): string {
  return status === "returned" ? "RTO / Returned" : status.replace(/_/g, " ");
}

export function getOrderStatusClasses(status: StoredOrder["orderStatus"]): string {
  switch (status) {
    case "pending_payment":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "confirmed":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "packed":
      return "bg-sky-100 text-sky-800 border-sky-200";
    case "shipped":
      return "bg-indigo-100 text-indigo-800 border-indigo-200";
    case "delivered":
      return "bg-teal-100 text-teal-800 border-teal-200";
    case "cancelled":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "returned":
      return "bg-orange-100 text-orange-900 border-orange-200";
    default:
      return "bg-slate-100 text-slate-800 border-slate-200";
  }
}

export function getPaymentStatusClasses(status: StoredOrder["paymentStatus"]): string {
  switch (status) {
    case "paid":
      return "text-emerald-700 bg-emerald-50 border-emerald-200";
    case "pending":
      return "text-amber-800 bg-amber-50 border-amber-200";
    case "failed":
      return "text-rose-700 bg-rose-50 border-rose-200";
    case "refunded":
    case "partially_refunded":
      return "text-purple-700 bg-purple-50 border-purple-200";
    default:
      return "text-slate-600 bg-slate-50 border-slate-200";
  }
}

export interface OrderFilterParams {
  q?: string;
  status?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  risk?: string;
  from?: string;
  to?: string;
}

export function filterOrders(
  orders: StoredOrder[],
  filters: OrderFilterParams
): StoredOrder[] {
  const needle = (filters.q ?? "").trim().toLowerCase();
  const fromTs = filters.from ? new Date(`${filters.from}T00:00:00+05:30`).getTime() : null;
  const toTs = filters.to ? new Date(`${filters.to}T23:59:59+05:30`).getTime() : null;

  return orders.filter((o) => {
    if (needle) {
      const addr = o.shippingAddressSnapshot;
      const haystack = [
        o.orderNumber,
        addr.recipient,
        addr.mobile,
        addr.city,
        addr.state,
        addr.pincode,
        o.awbNumber ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }

    if (filters.status && o.orderStatus !== filters.status) return false;
    if (filters.paymentMethod && o.paymentMethod !== filters.paymentMethod) return false;
    if (filters.paymentStatus && o.paymentStatus !== filters.paymentStatus) return false;

    if (filters.risk) {
      const flags = getOrderAnomalies(o).map((a) => a.flag);
      if (filters.risk === "any") {
        if (flags.length === 0) return false;
      } else if (filters.risk === "payment_issue") {
        if (!flags.includes("refund_needed") && !flags.includes("cod_failed") && !flags.includes("pending_prepaid")) {
          return false;
        }
      } else if (filters.risk === "cancelled_refund") {
        if (o.orderStatus !== "cancelled" && !flags.includes("refund_needed")) return false;
      } else if (!flags.includes(filters.risk as RiskFlag)) {
        return false;
      }
    }

    if (fromTs !== null && new Date(o.placedAt).getTime() < fromTs) return false;
    if (toTs !== null && new Date(o.placedAt).getTime() > toTs) return false;

    return true;
  });
}
