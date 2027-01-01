"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  MessageCircle,
  Printer,
  RefreshCw,
  Truck,
  X,
} from "lucide-react";
import { RefundManagementSection } from "@/components/admin/RefundManagementSection";
import {
  formatOrderINR,
  formatOrderTimeIST,
  getOrderAnomalies,
  getOrderStatusClasses,
  getOrderStatusLabel,
  getPaymentStatusClasses,
} from "@/lib/admin/order-utils";
import type {
  ShipmentActionStatus,
  StoredOrder,
} from "@/lib/repos/orders";
import {
  paiseToInr,
  type RefundReasonCode,
  type RefundRecord,
  type RefundSummary,
} from "@/lib/admin/refund-types";

export type DrawerTab = "overview" | "refunds" | "timeline";

interface OrderDetailDrawerProps {
  order: StoredOrder | null;
  initialTab?: DrawerTab;
  variantThumbnails: Record<string, string>;
  storeDisplayName?: string;
  supportPhone?: string;
  refundShippingFeeByDefault?: boolean;
  onClose: () => void;
  onOrderUpdated?: (order: StoredOrder) => void;
  onToast?: (type: "success" | "error", text: string) => void;
  onSaveNotes: (orderId: string, staffNotes: string) => Promise<void>;
  onCopy: (text: string, label: string) => void;
  onPrintSlip: (orders: StoredOrder[]) => void;
  onCodVerification: (
    orderId: string,
    result: "verified" | "failed",
    channel: "phone" | "message",
    note: string
  ) => Promise<void>;
  onReturnInspection: (
    orderId: string,
    result: "restock" | "do_not_restock",
    confirmLegacyRestock: boolean
  ) => Promise<void>;
  onUpdateShipmentStatus: (
    order: StoredOrder,
    status: ShipmentActionStatus,
    note?: string
  ) => Promise<void>;
  onAction: (
    order: StoredOrder,
    action: "confirm" | "pack" | "ship" | "deliver" | "rto" | "cancel"
  ) => void;
}

export function OrderDetailDrawer({
  order,
  initialTab = "overview",
  variantThumbnails,
  storeDisplayName = "Aura Shades",
  supportPhone = "",
  refundShippingFeeByDefault = false,
  onClose,
  onOrderUpdated,
  onToast,
  onSaveNotes,
  onCopy,
  onPrintSlip,
  onCodVerification,
  onReturnInspection,
  onUpdateShipmentStatus,
  onAction,
}: OrderDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  // Notes & existing workflows
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [codChannel, setCodChannel] = useState<"phone" | "message">("phone");
  const [codNote, setCodNote] = useState("");
  const [savingCod, setSavingCod] = useState(false);
  const [inspectingReturn, setInspectingReturn] = useState(false);
  const [ndrNote, setNdrNote] = useState("");

  // Refund state
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [refundSummary, setRefundSummary] = useState<RefundSummary | null>(null);
  const [loadingRefunds, setLoadingRefunds] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundBusy, setRefundBusy] = useState(false);

  const [refundMode, setRefundMode] = useState<"full" | "partial">("full");
  const [partialAmount, setPartialAmount] = useState("");
  const [reasonCode, setReasonCode] =
    useState<RefundReasonCode>("cancelled_order");
  const [refundNote, setRefundNote] = useState("");
  const [restockItems, setRestockItems] = useState(false);
  const [codPayoutMethod, setCodPayoutMethod] = useState<"upi" | "bank_transfer">(
    "upi"
  );
  const [codUtrRef, setCodUtrRef] = useState("");

  // Inline confirmations
  const [confirmStep, setConfirmStep] = useState<
    | null
    | { kind: "approve"; refund: RefundRecord }
    | { kind: "initiate"; amountPaise: number; idempotencyKey: string }
    | { kind: "reject"; refund: RefundRecord }
  >(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadRefunds = useCallback(async (orderId: string) => {
    setLoadingRefunds(true);
    setRefundError(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${orderId}/refunds`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data?.error?.message ?? "Could not load refunds.");
        return;
      }
      setRefunds(data.refunds ?? []);
      setRefundSummary(data.summary ?? null);
    } catch {
      setRefundError("Network error loading refunds.");
    } finally {
      setLoadingRefunds(false);
    }
  }, []);

  useEffect(() => {
    if (!order) return;
    setActiveTab(initialTab);
    setNotes(order.staffNotes ?? "");
    setConfirmStep(null);
    setRejectReason("");
    setRefundError(null);
    setRefundMode("full");
    setPartialAmount("");
    setRefundNote("");
    setCodUtrRef("");
    setReasonCode(
      order.cancelReason === "checkout_expired"
        ? "late_capture"
        : order.orderStatus === "returned"
        ? "customer_return"
        : "cancelled_order"
    );
    void loadRefunds(order.orderId);
  }, [order?.orderId, initialTab, loadRefunds]);

  useEffect(() => {
    if (!order || activeTab !== "refunds") return;
    const t = setTimeout(() => {
      document
        .getElementById("refund-management-section")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
    return () => clearTimeout(t);
  }, [order?.orderId, activeTab]);

  useEffect(() => {
    if (!order) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, onClose]);

  if (!order) return null;

  const addr = order.shippingAddressSnapshot;
  const anomalies = getOrderAnomalies(order);
  const timeline = [...(order.statusHistory ?? [])].reverse();
  const cleanPhone = addr.mobile.replace(/\D/g, "");
  const supportLine = supportPhone ? ` For support, contact ${supportPhone}.` : "";
  const waHref = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
    `Hi ${addr.recipient}, regarding your ${storeDisplayName} order ${order.orderNumber}.${supportLine}`
  )}`;

  const initiatedRefund = refunds.find((r) => r.status === "initiated") ?? null;
  const processingRefund =
    refunds.find((r) => r.status === "processing") ?? null;
  const pendingRefundCount = refundSummary?.pendingRefundCount ?? 0;
  const remainingCapPaise = refundSummary?.remainingCapPaise ?? 0;
  const remainingUnrefundedPaise =
    refundSummary?.remainingUnrefundedPaise ?? 0;
  const allRefunded =
    order.paymentMethod === "prepaid" &&
    refunds.some((r) => r.status === "processed") &&
    remainingUnrefundedPaise === 0;

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await onSaveNotes(order.orderId, notes);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleCodVerification = async (result: "verified" | "failed") => {
    setSavingCod(true);
    try {
      await onCodVerification(order.orderId, result, codChannel, codNote);
    } finally {
      setSavingCod(false);
    }
  };

  const handleReturnInspection = async (
    result: "restock" | "do_not_restock"
  ) => {
    const confirmLegacyRestock =
      result === "restock" &&
      order.stockReservationStatus === "legacy_unreserved";
    if (
      confirmLegacyRestock &&
      !window.confirm(
        "This legacy order never reserved stock. Restocking may duplicate inventory. Continue?"
      )
    ) {
      return;
    }
    setInspectingReturn(true);
    try {
      await onReturnInspection(order.orderId, result, confirmLegacyRestock);
    } finally {
      setInspectingReturn(false);
    }
  };

  const handleApproveRefund = async (refund: RefundRecord) => {
    setRefundBusy(true);
    setRefundError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/orders/${order.orderId}/refunds/${refund.refundId}/approve`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }
      );
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data?.error?.message ?? "Refund approval failed.");
        return;
      }
      setConfirmStep(null);
      if (data.order) onOrderUpdated?.(data.order);
      await loadRefunds(order.orderId);
      onToast?.(
        "success",
        data.refund?.status === "processed"
          ? `Refund ₹${data.refund.amount} processed (${data.refund.gatewayRefundId ?? "mock"}).`
          : `Refund status: ${data.refund?.status ?? "updated"}.`
      );
    } catch {
      setRefundError("Network error approving refund.");
    } finally {
      setRefundBusy(false);
    }
  };

  const handleInitiateRefund = async (idempotencyKey: string) => {
    setRefundBusy(true);
    setRefundError(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${order.orderId}/refunds`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          mode: refundMode,
          amount: refundMode === "partial" ? Number(partialAmount) : undefined,
          reasonCode,
          note: refundNote,
          restockItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data?.error?.message ?? "Could not initiate refund.");
        return;
      }
      setConfirmStep(null);
      setPartialAmount("");
      setRefundNote("");
      if (data.order) onOrderUpdated?.(data.order);
      await loadRefunds(order.orderId);
      onToast?.("success", `Refund ₹${data.refund.amount} initiated.`);
    } catch {
      setRefundError("Network error initiating refund.");
    } finally {
      setRefundBusy(false);
    }
  };

  const handleRejectRefund = async (refund: RefundRecord) => {
    if (!rejectReason.trim()) {
      setRefundError("Enter a rejection reason.");
      return;
    }
    setRefundBusy(true);
    setRefundError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/orders/${order.orderId}/refunds/${refund.refundId}/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data?.error?.message ?? "Could not reject refund task.");
        return;
      }
      setConfirmStep(null);
      setRejectReason("");
      if (data.order) onOrderUpdated?.(data.order);
      await loadRefunds(order.orderId);
      onToast?.("success", "Refund task cancelled.");
    } catch {
      setRefundError("Network error cancelling refund task.");
    } finally {
      setRefundBusy(false);
    }
  };

  const handleRetryFailed = async (refund: RefundRecord) => {
    setRefundBusy(true);
    setRefundError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/orders/${order.orderId}/refunds/${refund.refundId}/retry`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data?.error?.message ?? "Could not retry refund.");
        return;
      }
      if (data.order) onOrderUpdated?.(data.order);
      await loadRefunds(order.orderId);
      onToast?.("success", "Created new refund attempt ready for approval.");
    } catch {
      setRefundError("Network error retrying refund.");
    } finally {
      setRefundBusy(false);
    }
  };

  const handleCodMarkPaid = async () => {
    if (!initiatedRefund || !codUtrRef.trim()) return;
    setRefundBusy(true);
    setRefundError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/orders/${order.orderId}/refunds/${initiatedRefund.refundId}/mark-paid`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payoutMethod: codPayoutMethod,
            utrReference: codUtrRef.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data?.error?.message ?? "Could not mark COD payout paid.");
        return;
      }
      setCodUtrRef("");
      if (data.order) onOrderUpdated?.(data.order);
      await loadRefunds(order.orderId);
      onToast?.("success", "COD manual payout marked paid.");
    } catch {
      setRefundError("Network error updating COD payout.");
    } finally {
      setRefundBusy(false);
    }
  };

  const handleReconcile = async (refund: RefundRecord) => {
    setRefundBusy(true);
    try {
      await fetch(
        `/api/v1/admin/orders/${order.orderId}/refunds/${refund.refundId}/reconcile`,
        { method: "POST" }
      );
      await loadRefunds(order.orderId);
      onToast?.("success", "Refund status refreshed.");
    } finally {
      setRefundBusy(false);
    }
  };

  const shipmentStatus = order.shipmentStatus ?? "pending";
  const shipmentActions: Array<[ShipmentActionStatus, string]> =
    shipmentStatus === "packed"
      ? [["picked_up", "Simulate courier pickup"]]
      : shipmentStatus === "picked_up"
      ? [["in_transit", "Mark in transit"]]
      : order.shipmentException?.type === "ndr"
      ? [
          ["in_transit", "Schedule re-attempt"],
          ["rto_initiated", "Start RTO"],
        ]
      : shipmentStatus === "in_transit"
      ? [
          ["out_for_delivery", "Out for delivery"],
          ["ndr", "Report NDR"],
        ]
      : shipmentStatus === "out_for_delivery"
      ? [
          ["delivered", "Mark delivered"],
          ["ndr", "Report NDR"],
        ]
      : shipmentStatus === "rto_initiated"
      ? [["rto_delivered", "Mark RTO received"]]
      : [];

  const canInitiatePrepaid =
    order.paymentMethod === "prepaid" &&
    (order.paymentStatus === "paid" ||
      order.paymentStatus === "partially_refunded") &&
    !initiatedRefund &&
    remainingCapPaise > 0;

  const partialAmountPaise =
    refundMode === "partial"
      ? Math.round((Number(partialAmount) || 0) * 100)
      : remainingCapPaise;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1E1B19]/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${order.orderNumber} details`}
        className="flex h-full w-full max-w-xl flex-col bg-[#FFF8F5] text-[#1F1B17] shadow-2xl"
      >
        {/* Sticky Top Header */}
        <div className="shrink-0 border-b border-[#D0C4BE] bg-[#1E1B19] px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-lg font-bold tabular-nums text-amber-400">
                  {order.orderNumber}
                </h2>
                <button
                  type="button"
                  onClick={() => onCopy(order.orderNumber, "Order ID")}
                  className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label="Copy order number"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getOrderStatusClasses(
                    order.orderStatus
                  )}`}
                >
                  {getOrderStatusLabel(order.orderStatus)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Placed {formatOrderTimeIST(order.placedAt)} · Locale:{" "}
                {order.locale.toUpperCase()}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close order details"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Sticky Sub-Bar Tabs */}
        <div
          role="tablist"
          aria-label="Order detail sections"
          className="flex shrink-0 border-b border-[#D0C4BE] bg-white px-5"
        >
          {(
            [
              { key: "overview" as DrawerTab, label: "Overview" },
              { key: "refunds" as DrawerTab, label: "Refunds" },
              { key: "timeline" as DrawerTab, label: "Timeline" },
            ] as const
          ).map((t) => {
            const selected = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 border-b-2 px-4 text-xs font-bold transition ${
                  selected
                    ? "border-[#1E1B19] text-[#1F1B17]"
                    : "border-transparent text-[#6E645E] hover:text-[#1F1B17]"
                }`}
              >
                <span>{t.label}</span>
                {t.key === "refunds" && pendingRefundCount > 0 && (
                  <span className="rounded-full bg-[#FFDAD5] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#BA1A1A]">
                    {pendingRefundCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Middle Body */}
        <div
          ref={bodyRef}
          className="flex-1 space-y-4 overflow-y-auto p-5 pb-24 text-sm"
        >
          {/* Alert Banner */}
          {anomalies.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-[#FFB4AB] bg-[#FFDAD5]/60 p-3 text-xs">
              {anomalies.map((a) => (
                <div
                  key={a.flag}
                  className={`flex items-center gap-2 font-semibold ${
                    a.severity === "danger"
                      ? "text-[#BA1A1A]"
                      : a.severity === "warning"
                      ? "text-amber-900"
                      : "text-[#1F1B17]"
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{a.label}</span>
                </div>
              ))}
            </div>
          )}

          {activeTab === "overview" && (
            <>
              {/* Action strip */}
              <div className="flex flex-wrap gap-2">
                {order.orderStatus === "pending_payment" &&
                  ((order.paymentMethod === "prepaid" &&
                    order.paymentStatus === "paid") ||
                    (order.paymentMethod === "cod" &&
                      order.codVerification?.result === "verified")) && (
                    <button
                      type="button"
                      onClick={() => onAction(order, "confirm")}
                      className="min-h-[36px] rounded-lg bg-[#006D30] px-3 text-xs font-bold text-white"
                    >
                      Confirm order
                    </button>
                  )}
                {order.orderStatus === "confirmed" && (
                  <button
                    type="button"
                    onClick={() => onAction(order, "pack")}
                    className="min-h-[36px] rounded-lg bg-sky-600 px-3 text-xs font-bold text-white"
                  >
                    Mark packed
                  </button>
                )}
                {order.orderStatus === "packed" &&
                  order.shipmentStatus !== "packed" && (
                    <button
                      type="button"
                      onClick={() => onAction(order, "ship")}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      <span>Ship order</span>
                    </button>
                  )}
                {order.orderStatus === "packed" &&
                  shipmentActions
                    .filter(([s]) => s === "picked_up")
                    .map(([s, label]) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void onUpdateShipmentStatus(order, s)}
                        className="min-h-[36px] rounded-lg bg-[#006D30] px-3 text-xs font-bold text-white"
                      >
                        {label}
                      </button>
                    ))}
                {order.orderStatus === "shipped" &&
                  ["in_transit", "out_for_delivery"].includes(shipmentStatus) && (
                    <label className="w-full text-xs font-semibold">
                      NDR reason (required to report exception)
                      <input
                        value={ndrNote}
                        onChange={(e) => setNdrNote(e.target.value)}
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-[#D0C4BE] bg-white px-2.5 font-normal"
                      />
                    </label>
                  )}
                {order.orderStatus === "shipped" &&
                  shipmentActions.map(([s, label]) => (
                    <button
                      key={s}
                      type="button"
                      disabled={s === "ndr" && !ndrNote.trim()}
                      onClick={() =>
                        void onUpdateShipmentStatus(
                          order,
                          s,
                          s === "ndr" ? ndrNote.trim() : undefined
                        )
                      }
                      className={`min-h-[36px] rounded-lg px-3 text-xs font-bold disabled:opacity-40 ${
                        s === "ndr" || s === "rto_initiated"
                          ? "border border-orange-300 bg-orange-50 text-orange-800"
                          : "bg-[#006D30] text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => onPrintSlip([order])}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D0C4BE] bg-white px-3 text-xs font-semibold text-[#1F1B17] hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Packing slip</span>
                </button>
                {["pending_payment", "confirmed", "packed"].includes(
                  order.orderStatus
                ) && (
                  <button
                    type="button"
                    onClick={() => onAction(order, "cancel")}
                    className="min-h-[36px] rounded-lg border border-[#FFB4AB] bg-[#FFDAD5]/50 px-3 text-xs font-bold text-[#BA1A1A]"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {/* COD verification box */}
              {order.orderStatus === "pending_payment" &&
                order.paymentMethod === "cod" && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs">
                    <h3 className="font-bold uppercase tracking-wider text-amber-950">
                      COD verification
                    </h3>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <select
                        value={codChannel}
                        onChange={(e) =>
                          setCodChannel(e.target.value as "phone" | "message")
                        }
                        className="min-h-[38px] rounded-lg border border-[#D0C4BE] bg-white px-2"
                      >
                        <option value="phone">Phone call</option>
                        <option value="message">Message</option>
                      </select>
                      <input
                        value={codNote}
                        onChange={(e) => setCodNote(e.target.value)}
                        placeholder="Verification note"
                        className="min-h-[38px] rounded-lg border border-[#D0C4BE] bg-white px-2"
                      />
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={savingCod}
                        onClick={() => handleCodVerification("verified")}
                        className="min-h-[36px] rounded-lg bg-[#006D30] px-3 font-bold text-white disabled:opacity-50"
                      >
                        Record verified
                      </button>
                      <button
                        type="button"
                        disabled={savingCod}
                        onClick={() => handleCodVerification("failed")}
                        className="min-h-[36px] rounded-lg border border-[#FFB4AB] bg-white px-3 font-bold text-[#BA1A1A] disabled:opacity-50"
                      >
                        Not verified
                      </button>
                    </div>
                  </div>
                )}

              {/* Return inspection */}
              {order.orderStatus === "returned" &&
                order.returnInspection?.status !== "completed" && (
                  <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-xs">
                    <h3 className="font-bold uppercase tracking-wider text-orange-950">
                      Return inspection
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={inspectingReturn}
                        onClick={() => handleReturnInspection("restock")}
                        className="min-h-[36px] rounded-lg bg-[#006D30] px-3 font-bold text-white"
                      >
                        Inspected — restock
                      </button>
                      <button
                        type="button"
                        disabled={inspectingReturn}
                        onClick={() => handleReturnInspection("do_not_restock")}
                        className="min-h-[36px] rounded-lg border border-[#D0C4BE] bg-white px-3 font-bold text-[#1F1B17]"
                      >
                        Do not restock
                      </button>
                    </div>
                  </div>
                )}

              {/* Customer & Address */}
              <div className="rounded-xl border border-[#D0C4BE] bg-white p-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6E645E]">
                  Customer &amp; Shipping Address
                </h3>
                <p className="mt-2 font-bold text-[#1F1B17]">{addr.recipient}</p>
                <p className="text-xs text-[#5C534E]">
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ""}
                  {addr.landmark ? ` (${addr.landmark})` : ""}
                </p>
                <p className="text-xs text-[#5C534E]">
                  {addr.city}, {addr.state} —{" "}
                  <span className="font-mono font-semibold">{addr.pincode}</span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold tabular-nums">
                    +91 {addr.mobile}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(addr.mobile, "Phone")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D0C4BE] px-2 py-1 font-semibold hover:bg-[#FFF8F5]"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#006D30] px-2.5 py-1 font-semibold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-3 w-3" />
                    WhatsApp
                  </a>
                </div>
              </div>

              {/* Payment & Fulfillment */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#D0C4BE] bg-white p-3.5 text-xs">
                  <h3 className="font-bold uppercase tracking-wider text-[#6E645E]">
                    Payment
                  </h3>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="font-bold uppercase">
                      {order.paymentMethod}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getPaymentStatusClasses(
                        order.paymentStatus
                      )}`}
                    >
                      {order.paymentStatus}
                    </span>
                  </div>
                  {order.gatewayPaymentId && (
                    <p className="mt-1 truncate font-mono text-[11px] text-[#5C534E]">
                      Ref: {order.gatewayPaymentId}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#D0C4BE] bg-white p-3.5 text-xs">
                  <h3 className="font-bold uppercase tracking-wider text-[#6E645E]">
                    Fulfillment / AWB
                  </h3>
                  <p className="mt-2">
                    Courier:{" "}
                    <strong>{order.courierName || "Not assigned"}</strong>
                  </p>
                  <p className="mt-1 font-mono">
                    AWB: {order.awbNumber || "—"}
                  </p>
                  {order.cancelReason && (
                    <p className="mt-1 font-medium text-[#BA1A1A]">
                      Cancel reason: {order.cancelReason}
                    </p>
                  )}
                </div>
              </div>

              {/* Line Items */}
              <div className="rounded-xl border border-[#D0C4BE] bg-white p-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6E645E]">
                  Line Items ({order.items.length})
                </h3>
                <ul className="mt-2 divide-y divide-[#E5D9CC]">
                  {order.items.map((item) => {
                    const thumb = variantThumbnails[item.productVariantId];
                    return (
                      <li
                        key={item.orderItemId}
                        className="flex items-center gap-3 py-2.5 text-xs"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E5D9CC] bg-[#FFF8F5] text-[9px] text-[#7A6F69]">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt={item.productNameSnapshot}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>SKU</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">
                            {item.productNameSnapshot}
                          </p>
                          <p className="font-mono text-[11px] tabular-nums text-[#5C534E]">
                            {item.skuSnapshot} · Qty {item.quantity} ×{" "}
                            {formatOrderINR(item.unitPrice)}
                          </p>
                        </div>
                        <span className="font-mono font-bold tabular-nums">
                          {formatOrderINR(item.lineTotal)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-3 space-y-1 border-t border-[#E5D9CC] pt-3 font-mono text-xs tabular-nums text-[#5C534E]">
                  <div className="flex justify-between">
                    <span>Subtotal (ex-GST)</span>
                    <span>{formatOrderINR(order.subtotalAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>GST ({order.gstType === "intra_state" ? "CGST+SGST" : "IGST"})</span>
                    <span>{formatOrderINR(order.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Shipping</span>
                    <span>{formatOrderINR(order.shippingFee)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#E5D9CC] pt-2 text-sm font-extrabold text-[#1F1B17]">
                    <span>Total</span>
                    <span>{formatOrderINR(order.totalAmount)}</span>
                  </div>
                </div>
              </div>

              {/* Staff Notes */}
              <div className="rounded-xl border border-[#D0C4BE] bg-white p-4">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6E645E]">
                  Internal Staff Notes
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Call notes, landmark clarification..."
                    className="mt-2 w-full rounded-lg border border-[#D0C4BE] p-2.5 text-xs font-normal text-[#1F1B17]"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={handleSaveNotes}
                  className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#1E1B19] px-3 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{savingNotes ? "Saving..." : "Save note"}</span>
                </button>
              </div>
            </>
          )}

          {activeTab === "refunds" && (
            <RefundManagementSection
              order={order}
              refundShippingFeeByDefault={refundShippingFeeByDefault}
              refunds={refunds}
              summary={refundSummary}
              loading={loadingRefunds}
              error={refundError}
              refundMode={refundMode}
              setRefundMode={setRefundMode}
              partialAmount={partialAmount}
              setPartialAmount={setPartialAmount}
              reasonCode={reasonCode}
              setReasonCode={setReasonCode}
              note={refundNote}
              setNote={setRefundNote}
              restockItems={restockItems}
              setRestockItems={setRestockItems}
              codPayoutMethod={codPayoutMethod}
              setCodPayoutMethod={setCodPayoutMethod}
              codUtrRef={codUtrRef}
              setCodUtrRef={setCodUtrRef}
              onRetryFailed={handleRetryFailed}
              busy={refundBusy}
            />
          )}

          {activeTab === "timeline" && (
            <div className="rounded-xl border border-[#D0C4BE] bg-white p-4">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6E645E]">
                Status &amp; Audit Timeline
              </h3>
              <ol className="mt-3 space-y-2.5 text-xs">
                {timeline.map((evt) => (
                  <li
                    key={evt.eventId}
                    className="border-l-2 border-amber-400 pl-3"
                  >
                    <p className="font-semibold text-[#1F1B17]">
                      {evt.toStatus
                        ? `${evt.fromStatus ?? "start"} → ${evt.toStatus}`
                        : evt.action.replace(/_/g, " ")}
                    </p>
                    {evt.note && (
                      <p className="text-[#5C534E]">{evt.note}</p>
                    )}
                    <p className="text-[11px] text-[#7A6F69]">
                      {formatOrderTimeIST(evt.timestamp)} · {evt.actor}
                    </p>
                  </li>
                ))}
                <li className="border-l-2 border-[#D0C4BE] pl-3">
                  <p className="font-semibold text-[#1F1B17]">Order placed</p>
                  <p className="text-[11px] text-[#7A6F69]">
                    {formatOrderTimeIST(order.placedAt)} · customer
                  </p>
                </li>
              </ol>
            </div>
          )}

          {/* Inline Confirmation Popover inside body */}
          {confirmStep && (
            <div className="rounded-xl border-2 border-[#1E1B19] bg-white p-4 text-xs shadow-lg">
              {confirmStep.kind === "approve" && (
                <>
                  <h4 className="text-sm font-bold text-[#1F1B17]">
                    Confirm refund approval
                  </h4>
                  <p className="mt-1 font-mono tabular-nums text-[#5C534E]">
                    Amount: <strong>{formatOrderINR(confirmStep.refund.amount)}</strong> · Gateway:{" "}
                    <strong>
                      razorpay ({refundSummary?.mode === "live" ? "live" : "mock"})
                    </strong>
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-[#7A6F69]">
                    Idempotency-Key: {confirmStep.refund.idempotencyKey}
                  </p>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmStep(null)}
                      className="min-h-[36px] rounded-lg border border-[#D0C4BE] px-3 font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={refundBusy}
                      onClick={() => void handleApproveRefund(confirmStep.refund)}
                      className="min-h-[36px] rounded-lg bg-[#1E1B19] px-4 font-bold text-white disabled:opacity-50"
                    >
                      {refundBusy ? "Processing..." : "Confirm & refund"}
                    </button>
                  </div>
                </>
              )}

              {confirmStep.kind === "initiate" && (
                <>
                  <h4 className="text-sm font-bold text-[#1F1B17]">
                    Confirm new refund
                  </h4>
                  <p className="mt-1 font-mono tabular-nums text-[#5C534E]">
                    Amount:{" "}
                    <strong>{formatOrderINR(paiseToInr(confirmStep.amountPaise))}</strong>{" "}
                    · Mode: <strong>{refundSummary?.mode ?? "mock"}</strong>
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-[#7A6F69]">
                    Idempotency-Key: {confirmStep.idempotencyKey}
                  </p>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmStep(null)}
                      className="min-h-[36px] rounded-lg border border-[#D0C4BE] px-3 font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={refundBusy}
                      onClick={() =>
                        void handleInitiateRefund(confirmStep.idempotencyKey)
                      }
                      className="min-h-[36px] rounded-lg bg-[#1E1B19] px-4 font-bold text-white disabled:opacity-50"
                    >
                      {refundBusy ? "Initiating..." : "Confirm initiate"}
                    </button>
                  </div>
                </>
              )}

              {confirmStep.kind === "reject" && (
                <>
                  <h4 className="text-sm font-bold text-[#BA1A1A]">
                    Reject / cancel refund task
                  </h4>
                  <input
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Reason for rejecting refund task *"
                    className="mt-2 min-h-[38px] w-full rounded-lg border border-[#D0C4BE] px-2.5 text-xs"
                  />
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmStep(null)}
                      className="min-h-[36px] rounded-lg border border-[#D0C4BE] px-3 font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={refundBusy || !rejectReason.trim()}
                      onClick={() => void handleRejectRefund(confirmStep.refund)}
                      className="min-h-[36px] rounded-lg bg-[#BA1A1A] px-4 font-bold text-white disabled:opacity-50"
                    >
                      Confirm reject
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Sticky Bottom Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#D0C4BE] bg-white px-5 py-3.5">
          <div className="text-xs">
            <span className="text-[#6E645E]">
              {order.paymentMethod === "cod"
                ? "COD manual payout"
                : "To refund:"}{" "}
            </span>
            <span className="font-mono text-sm font-extrabold tabular-nums text-[#1F1B17]">
              {order.paymentMethod === "prepaid"
                ? initiatedRefund
                  ? formatOrderINR(initiatedRefund.amount)
                  : remainingCapPaise > 0
                  ? formatOrderINR(paiseToInr(remainingCapPaise))
                  : "₹0.00"
                : initiatedRefund
                ? formatOrderINR(initiatedRefund.amount)
                : "No refundable balance"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allRefunded ? (
              <>
                <span className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#E6F4EC] px-3 text-xs font-bold text-[#006D30]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Refunded
                </span>
                <button
                  type="button"
                  onClick={() => onPrintSlip([order])}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#D0C4BE] px-3 text-xs font-semibold text-[#1F1B17]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Credit note
                </button>
              </>
            ) : processingRefund ? (
              <button
                type="button"
                disabled={refundBusy}
                onClick={() => void handleReconcile(processingRefund)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D0C4BE] bg-white px-4 text-xs font-bold text-[#1F1B17] hover:bg-[#FFF8F5]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Check status / Reconcile
              </button>
            ) : order.paymentMethod === "prepaid" && initiatedRefund ? (
              <>
                <button
                  type="button"
                  disabled={refundBusy}
                  onClick={() =>
                    setConfirmStep({ kind: "reject", refund: initiatedRefund })
                  }
                  className="min-h-[40px] rounded-lg border border-[#D0C4BE] bg-white px-3 text-xs font-semibold text-[#BA1A1A] hover:bg-[#FFDAD5]/40"
                >
                  Reject / Cancel task
                </button>
                <button
                  type="button"
                  disabled={refundBusy}
                  onClick={() =>
                    setConfirmStep({ kind: "approve", refund: initiatedRefund })
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E1B19] px-4 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve &amp; refund
                </button>
              </>
            ) : canInitiatePrepaid ? (
              <button
                type="button"
                disabled={
                  refundBusy ||
                  partialAmountPaise <= 0 ||
                  partialAmountPaise > remainingCapPaise
                }
                onClick={() =>
                  setConfirmStep({
                    kind: "initiate",
                    amountPaise: partialAmountPaise,
                    idempotencyKey: crypto.randomUUID(),
                  })
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E1B19] px-4 text-xs font-bold text-white hover:opacity-90 disabled:opacity-45"
              >
                Initiate refund
              </button>
            ) : order.paymentMethod === "cod" && initiatedRefund ? (
              <button
                type="button"
                disabled={refundBusy || !codUtrRef.trim()}
                onClick={() => void handleCodMarkPaid()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E1B19] px-4 text-xs font-bold text-white hover:opacity-90 disabled:opacity-45"
              >
                Mark paid (manual)
              </button>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  );
}
