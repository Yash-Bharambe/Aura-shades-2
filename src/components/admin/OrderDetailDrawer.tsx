"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  MessageCircle,
  Printer,
  Truck,
  X,
} from "lucide-react";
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

interface OrderDetailDrawerProps {
  order: StoredOrder | null;
  variantThumbnails: Record<string, string>;
  onClose: () => void;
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
  variantThumbnails,
  onClose,
  onSaveNotes,
  onCopy,
  onPrintSlip,
  onCodVerification,
  onReturnInspection,
  onUpdateShipmentStatus,
  onAction,
}: OrderDetailDrawerProps) {
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [codChannel, setCodChannel] = useState<"phone" | "message">("phone");
  const [codNote, setCodNote] = useState("");
  const [savingCod, setSavingCod] = useState(false);
  const [inspectingReturn, setInspectingReturn] = useState(false);
  const [ndrNote, setNdrNote] = useState("");

  useEffect(() => {
    setNotes(order?.staffNotes ?? "");
  }, [order?.orderId, order?.staffNotes]);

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
  const waHref = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
    `Hi ${addr.recipient}, regarding your Aura Shades order ${order.orderNumber}.`
  )}`;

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

  const paymentEvents = timeline.filter(
    (event) =>
      event.action.includes("payment") ||
      event.action.includes("refund") ||
      event.action.includes("cod_verification")
  );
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

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${order.orderNumber} details`}
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-950 px-5 py-4 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-lg font-bold text-amber-400">
                {order.orderNumber}
              </h2>
              <button
                type="button"
                onClick={() => onCopy(order.orderNumber, "Order ID")}
                className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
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
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          {/* Anomaly warnings */}
          {anomalies.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
              {anomalies.map((a) => (
                <div
                  key={a.flag}
                  className={`flex items-center gap-2 font-semibold ${
                    a.severity === "danger"
                      ? "text-rose-700"
                      : a.severity === "warning"
                      ? "text-amber-900"
                      : "text-slate-700"
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{a.label}</span>
                </div>
              ))}
            </div>
          )}

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2">
            {order.orderStatus === "pending_payment" &&
              ((order.paymentMethod === "prepaid" &&
                order.paymentStatus === "paid") ||
                (order.paymentMethod === "cod" &&
                  order.codVerification?.result === "verified")) && (
              <button
                type="button"
                onClick={() => onAction(order, "confirm")}
                className="min-h-[36px] rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Confirm order
              </button>
            )}
            {order.orderStatus === "pending_payment" &&
              order.paymentMethod === "prepaid" &&
              order.paymentStatus !== "paid" && (
                <p className="w-full rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-semibold text-amber-900">
                  Waiting for Razorpay to confirm captured payment. This order cannot be confirmed yet.
                </p>
              )}
            {order.orderStatus === "confirmed" && (
              <button
                type="button"
                onClick={() => onAction(order, "pack")}
                className="min-h-[36px] rounded-lg bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-500"
              >
                Mark packed
              </button>
            )}
            {order.orderStatus === "packed" &&
              order.shipmentStatus !== "packed" && (
              <button
                type="button"
                onClick={() => onAction(order, "ship")}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-500"
              >
                <Truck className="h-3.5 w-3.5" />
                <span>Ship order</span>
              </button>
            )}
            {order.orderStatus === "packed" &&
              shipmentActions
                .filter(([status]) => status === "picked_up")
                .map(([status, label]) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => void onUpdateShipmentStatus(order, status)}
                    className="min-h-[36px] rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-600"
                  >
                    {label}
                  </button>
                ))}
            {order.orderStatus === "shipped" &&
              ["in_transit", "out_for_delivery"].includes(shipmentStatus) && (
                <label className="w-full text-xs font-semibold text-slate-700">
                  NDR reason (required to report a delivery exception)
                  <input
                    value={ndrNote}
                    onChange={(event) => setNdrNote(event.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-2 font-normal"
                  />
                </label>
              )}
            {order.orderStatus === "shipped" &&
              shipmentActions.map(([status, label]) => (
                <button
                  key={status}
                  type="button"
                  disabled={status === "ndr" && !ndrNote.trim()}
                  onClick={() =>
                    void onUpdateShipmentStatus(
                      order,
                      status,
                      status === "ndr" ? ndrNote.trim() : undefined
                    )
                  }
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
                    status === "ndr" || status === "rto_initiated"
                      ? "border border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100 disabled:opacity-40"
                      : "bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40"
                  }`}
                >
                  {label}
                </button>
              ))}
            <button
              type="button"
              onClick={() => onPrintSlip([order])}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                className="min-h-[36px] rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                Cancel
              </button>
            )}
            {order.orderStatus === "cancelled" &&
              order.restockStatus === "pending" && (
                <button
                  type="button"
                  onClick={() => onAction(order, "cancel")}
                  className="min-h-[36px] rounded-lg bg-amber-400 px-3 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  Resume pending restock
                </button>
              )}
          </div>

          {order.orderStatus === "pending_payment" &&
            order.paymentMethod === "cod" && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-950">
                  COD verification
                </h3>
                {order.codVerification && (
                  <p className="mt-1 text-xs font-semibold text-slate-700">
                    Last result: {order.codVerification.result} via{" "}
                    {order.codVerification.channel} ·{" "}
                    {formatOrderTimeIST(order.codVerification.verifiedAt)}
                  </p>
                )}
                <label className="mt-3 block text-xs font-semibold text-slate-700">
                  Verified by
                  <select
                    value={codChannel}
                    onChange={(event) =>
                      setCodChannel(event.target.value as "phone" | "message")
                    }
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2"
                  >
                    <option value="phone">Phone call</option>
                    <option value="message">Message</option>
                  </select>
                </label>
                <label className="mt-2 block text-xs font-semibold text-slate-700">
                  Internal verification note
                  <input
                    value={codNote}
                    onChange={(event) => setCodNote(event.target.value)}
                    placeholder="Optional call/message outcome"
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2 font-normal"
                  />
                </label>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={savingCod}
                    onClick={() => handleCodVerification("verified")}
                    className="min-h-[36px] rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {savingCod ? "Saving..." : "Record verified"}
                  </button>
                  <button
                    type="button"
                    disabled={savingCod}
                    onClick={() => handleCodVerification("failed")}
                    className="min-h-[36px] rounded-lg border border-rose-300 bg-white px-3 text-xs font-bold text-rose-700 disabled:opacity-50"
                  >
                    Record not verified
                  </button>
                </div>
              </div>
            )}

          {order.orderStatus === "returned" && (
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-orange-950">
                Return inspection
              </h3>
              {order.returnInspection?.status === "completed" ? (
                <p className="mt-1 text-xs font-semibold text-slate-700">
                  Inspected {formatOrderTimeIST(order.returnInspection.inspectedAt)} ·{" "}
                  {order.returnInspection.result === "restock"
                    ? "restocked"
                    : "not eligible for restock"}
                </p>
              ) : (
                <>
                  <p className="mt-1 text-xs text-slate-700">
                    Confirm the physical inspection before putting these items back into stock.
                  </p>
                  {order.returnInspection?.status === "pending" && (
                    <p className="mt-2 text-xs font-semibold text-amber-900">
                      Restock is pending and can be safely resumed.
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={inspectingReturn}
                      onClick={() => handleReturnInspection("restock")}
                      className="min-h-[36px] rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {inspectingReturn ? "Saving..." : "Inspected — restock"}
                    </button>
                    {order.returnInspection?.status !== "pending" && (
                      <button
                        type="button"
                        disabled={inspectingReturn}
                        onClick={() =>
                          handleReturnInspection("do_not_restock")
                        }
                        className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 disabled:opacity-50"
                      >
                        Inspected — do not restock
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Customer & Address */}
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Customer &amp; Shipping Address
            </h3>
            <p className="mt-2 font-bold text-slate-900">{addr.recipient}</p>
            <p className="text-xs text-slate-600">
              {addr.line1}
              {addr.line2 ? `, ${addr.line2}` : ""}
              {addr.landmark ? ` (${addr.landmark})` : ""}
            </p>
            <p className="text-xs text-slate-600">
              {addr.city}, {addr.state} —{" "}
              <span className="font-mono font-semibold">{addr.pincode}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-semibold text-slate-800">
                +91 {addr.mobile}
              </span>
              <button
                type="button"
                onClick={() => onCopy(addr.mobile, "Phone")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
              >
                <MessageCircle className="h-3 w-3" />
                WhatsApp
              </a>
            </div>
          </div>

          {/* Payment & Shipping */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3.5 text-xs">
              <h3 className="font-bold uppercase tracking-wider text-slate-500">
                Payment
              </h3>
              <div className="mt-2 flex items-center gap-2">
                <span className="font-bold uppercase text-slate-900">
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
              {order.paymentMethodDetail && (
                <p className="mt-1 text-slate-600">
                  Detail: {order.paymentMethodDetail.toUpperCase()}
                </p>
              )}
              {order.gatewayPaymentId && (
                <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                  Ref: {order.gatewayPaymentId}
                </p>
              )}
              {order.refundReviewRequired && (
                <p className="mt-1.5 font-bold text-rose-700">
                  Refund task: {order.refundStatus ?? "pending"}
                </p>
              )}
              {order.codVerification && (
                <p className="mt-1.5 text-slate-600">
                  COD verification: {order.codVerification.result} via{" "}
                  {order.codVerification.channel}
                </p>
              )}
              {paymentEvents.length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                  {paymentEvents.map((event) => (
                    <li key={event.eventId}>
                      {event.action.replace(/_/g, " ")} ·{" "}
                      {formatOrderTimeIST(event.timestamp)}
                      {event.note ? ` — ${event.note}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 text-xs">
              <h3 className="font-bold uppercase tracking-wider text-slate-500">
                Fulfillment / AWB
              </h3>
              <p className="mt-2 text-slate-700">
                Courier:{" "}
                <strong className="text-slate-900">
                  {order.courierName || "Not assigned"}
                </strong>
              </p>
              <p className="mt-1 font-mono text-slate-700">
                AWB: {order.awbNumber || "—"}
              </p>
              {order.awbNumber && (
                <p className="mt-1 text-slate-700">
                  Shipment status:{" "}
                  <strong>{shipmentStatus.replace(/_/g, " ")}</strong>
                  {order.shipmentException?.type === "ndr" ? " · NDR" : ""}
                </p>
              )}
              {order.trackingUrl && (
                <a
                  href={order.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block font-semibold text-indigo-700 underline"
                >
                  Track shipment
                </a>
              )}
              {order.restockStatus && (
                <p className="mt-1 text-slate-600">
                  Restock: {order.restockStatus}
                </p>
              )}
              {order.cancelReason && (
                <p className="mt-1.5 font-medium text-rose-700">
                  Cancel reason: {order.cancelReason}
                </p>
              )}
            </div>
          </div>

          {/* Line Items */}
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Line Items ({order.items.length})
            </h3>
            <ul className="mt-3 divide-y divide-slate-100">
              {order.items.map((item) => {
                const thumb = variantThumbnails[item.productVariantId];
                return (
                  <li
                    key={item.orderItemId}
                    className="flex items-center gap-3 py-2.5 text-xs"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-[9px] text-slate-400">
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
                      <p className="truncate font-semibold text-slate-900">
                        {item.productNameSnapshot}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {item.skuSnapshot} · Qty {item.quantity} ×{" "}
                        {formatOrderINR(item.unitPrice)}
                      </p>
                    </div>
                    <span className="font-bold text-slate-900">
                      {formatOrderINR(item.lineTotal)}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Subtotal (ex-GST)</span>
                <span>{formatOrderINR(order.subtotalAmount)}</span>
              </div>
              {Number(order.discountAmount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount (ex-GST)</span>
                  <span>-{formatOrderINR(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>
                  GST ({order.gstType === "intra_state" ? "CGST+SGST" : "IGST"})
                </span>
                <span>{formatOrderINR(order.taxAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Shipping</span>
                <span>{formatOrderINR(order.shippingFee)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-sm font-extrabold text-slate-950">
                <span>Total</span>
                <span>{formatOrderINR(order.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Internal Staff Notes */}
          <div className="rounded-xl border border-slate-200 p-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Internal Staff Notes
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Call notes, landmark clarification, courier pickup note..."
                className="mt-2 w-full rounded-lg border border-slate-300 p-2.5 text-xs font-normal text-slate-900 outline-none focus:border-slate-950"
              />
            </label>
            <button
              type="button"
              disabled={savingNotes}
              onClick={handleSaveNotes}
              className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-950 px-3 text-xs font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{savingNotes ? "Saving..." : "Save note"}</span>
            </button>
          </div>

          {/* Status / Audit Timeline */}
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Status &amp; Audit Timeline
            </h3>
            <ol className="mt-3 space-y-2.5 text-xs">
              {timeline.map((evt) => (
                <li
                  key={evt.eventId}
                  className="border-l-2 border-amber-400 pl-3"
                >
                  <p className="font-semibold text-slate-900">
                    {evt.toStatus
                      ? `${evt.fromStatus ?? "start"} → ${evt.toStatus}`
                      : evt.action.replace(/_/g, " ")}
                  </p>
                  {evt.note && <p className="text-slate-600">{evt.note}</p>}
                  <p className="text-[11px] text-slate-400">
                    {formatOrderTimeIST(evt.timestamp)} · {evt.actor}
                  </p>
                </li>
              ))}
              <li className="border-l-2 border-slate-300 pl-3">
                <p className="font-semibold text-slate-900">Order placed</p>
                <p className="text-[11px] text-slate-400">
                  {formatOrderTimeIST(order.placedAt)} · customer
                </p>
              </li>
            </ol>
          </div>
        </div>
      </aside>
    </div>
  );
}
