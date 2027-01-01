"use client";

import { RefreshCw, RotateCcw } from "lucide-react";
import { formatOrderINR, formatOrderTimeIST } from "@/lib/admin/order-utils";
import type { StoredOrder } from "@/lib/repos/orders";
import {
  REFUND_REASONS,
  paiseToInr,
  type RefundReasonCode,
  type RefundRecord,
  type RefundSummary,
} from "@/lib/admin/refund-types";

interface RefundManagementSectionProps {
  order: StoredOrder;
  refundShippingFeeByDefault: boolean;
  refunds: RefundRecord[];
  summary: RefundSummary | null;
  loading: boolean;
  error: string | null;
  refundMode: "full" | "partial";
  setRefundMode: (mode: "full" | "partial") => void;
  partialAmount: string;
  setPartialAmount: (val: string) => void;
  reasonCode: RefundReasonCode;
  setReasonCode: (code: RefundReasonCode) => void;
  note: string;
  setNote: (val: string) => void;
  restockItems: boolean;
  setRestockItems: (val: boolean) => void;
  codPayoutMethod: "upi" | "bank_transfer";
  setCodPayoutMethod: (m: "upi" | "bank_transfer") => void;
  codUtrRef: string;
  setCodUtrRef: (val: string) => void;
  onRetryFailed: (refund: RefundRecord) => Promise<void>;
  busy: boolean;
}

function refundStatusBadge(status: RefundRecord["status"]) {
  switch (status) {
    case "processed":
      return "bg-[#E6F4EC] text-[#006D30] border-[#B7DFC7]";
    case "processing":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "initiated":
      return "bg-amber-50 text-amber-900 border-amber-200";
    case "failed":
      return "bg-[#FFDAD5] text-[#BA1A1A] border-[#FFB4AB]";
    case "rejected":
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

export function RefundManagementSection({
  order,
  refundShippingFeeByDefault,
  refunds,
  summary,
  loading,
  error,
  refundMode,
  setRefundMode,
  partialAmount,
  setPartialAmount,
  reasonCode,
  setReasonCode,
  note,
  setNote,
  restockItems,
  setRestockItems,
  codPayoutMethod,
  setCodPayoutMethod,
  codUtrRef,
  setCodUtrRef,
  onRetryFailed,
  busy,
}: RefundManagementSectionProps) {
  const mode = summary?.mode ?? "mock";
  const remainingCapPaise = summary?.remainingCapPaise ?? 0;
  const remainingCapNum = remainingCapPaise / 100;
  const defaultPartialRefundPaise = Math.max(
    0,
    remainingCapPaise -
      (refundShippingFeeByDefault
        ? 0
        : Math.min(remainingCapPaise, Math.round(Number(order.shippingFee) * 100)))
  );
  const isPrepaid = order.paymentMethod === "prepaid";
  const isCod = order.paymentMethod === "cod";
  const hasInitiated = refunds.some((r) => r.status === "initiated");
  const canCreatePrepaidRefund =
    isPrepaid &&
    (order.paymentStatus === "paid" ||
      order.paymentStatus === "partially_refunded") &&
    !hasInitiated &&
    remainingCapPaise > 0;

  const partialNum = Number(partialAmount);
  const partialCapExceeded =
    refundMode === "partial" &&
    partialAmount.trim() !== "" &&
    Number.isFinite(partialNum) &&
    partialNum > remainingCapNum;

  const restockLocked =
    order.stockReservationStatus === "committed" &&
    order.returnInspection?.result !== "restock";

  return (
    <section
      id="refund-management-section"
      aria-labelledby="refund-management-heading"
      className="space-y-4 rounded-xl border border-[#D0C4BE] bg-white p-4 text-xs text-[#1F1B17]"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5D9CC] pb-3">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4 text-[#1E1B19]" />
          <h3
            id="refund-management-heading"
            className="text-sm font-bold text-[#1F1B17]"
          >
            Refunds
          </h3>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
              mode === "live"
                ? "bg-emerald-100 text-[#006D30]"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {mode === "live" ? "RAZORPAY LIVE" : "MOCK MODE"}
          </span>
        </div>

        <span className="font-mono font-bold tabular-nums text-[#1F1B17]">
          Remaining: {formatOrderINR(paiseToInr(summary?.remainingUnrefundedPaise ?? 0))}
        </span>
      </div>

      {/* Policy helper */}
      <p className="rounded-lg bg-[#FFF8F5] px-3 py-2 text-[11px] text-[#5C534E]">
        {isCod
          ? "COD order: Gateway refunds are disabled. Manual UPI or bank transfer requires a non-empty UTR/transaction reference."
          : `Policy (FR-REF-01): Shipping (${formatOrderINR(order.shippingFee)}) is ${
              refundShippingFeeByDefault ? "included" : "excluded"
            } by default for partial returns. Full prepaid cancellations can refund up to the captured order total.`}
      </p>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#FFB4AB] bg-[#FFDAD5] px-3 py-2 text-xs font-semibold text-[#BA1A1A]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          <div className="h-10 animate-pulse rounded-lg bg-[#F5EDE8]" />
          <div className="h-16 animate-pulse rounded-lg bg-[#F5EDE8]" />
        </div>
      ) : (
        <>
          {/* New Refund Controls (Prepaid eligible & no active initiated row) */}
          {canCreatePrepaidRefund && (
            <div className="space-y-3 rounded-xl border border-[#E5D9CC] bg-[#FFF8F5] p-3.5">
              <div className="flex rounded-lg border border-[#D0C4BE] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setRefundMode("full")}
                  className={`min-h-[34px] flex-1 rounded-md text-xs font-bold transition ${
                    refundMode === "full"
                      ? "bg-[#1E1B19] text-white"
                      : "text-[#5C534E] hover:text-[#1F1B17]"
                  }`}
                >
                  Full refund
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRefundMode("partial");
                    setPartialAmount(paiseToInr(defaultPartialRefundPaise));
                  }}
                  className={`min-h-[34px] flex-1 rounded-md text-xs font-bold transition ${
                    refundMode === "partial"
                      ? "bg-[#1E1B19] text-white"
                      : "text-[#5C534E] hover:text-[#1F1B17]"
                  }`}
                >
                  Partial refund
                </button>
              </div>

              {refundMode === "partial" && (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="partial-refund-input"
                      className="font-semibold text-[#1F1B17]"
                    >
                      Refund amount (₹)
                    </label>
                    <button
                      type="button"
                      onClick={() => setPartialAmount(paiseToInr(remainingCapPaise))}
                      className="rounded-full border border-[#D0C4BE] bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#1F1B17] hover:bg-slate-50"
                    >
                      Max ({formatOrderINR(paiseToInr(remainingCapPaise))})
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] text-[#5C534E]">
                    Partial refund starts at {formatOrderINR(paiseToInr(defaultPartialRefundPaise))}{" "}
                    {refundShippingFeeByDefault ? "(shipping included)" : "(shipping excluded)"}.
                  </p>
                  <input
                    id="partial-refund-input"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remainingCapNum}
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(e.target.value)}
                    placeholder={`Up to ${paiseToInr(remainingCapPaise)}`}
                    className={`mt-1 min-h-[38px] w-full rounded-lg border px-3 font-mono text-sm tabular-nums ${
                      partialCapExceeded
                        ? "border-[#BA1A1A] bg-[#FFDAD5]/30"
                        : "border-[#D0C4BE] bg-white"
                    }`}
                  />
                  {partialCapExceeded && (
                    <p className="mt-1 text-[11px] font-semibold text-[#BA1A1A]">
                      REFUND_CAP_EXCEEDED: Max refundable is{" "}
                      {formatOrderINR(paiseToInr(remainingCapPaise))}.
                    </p>
                  )}
                </div>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block font-semibold text-[#1F1B17]">
                    Reason
                  </span>
                  <select
                    value={reasonCode}
                    onChange={(e) =>
                      setReasonCode(e.target.value as RefundReasonCode)
                    }
                    className="min-h-[38px] w-full rounded-lg border border-[#D0C4BE] bg-white px-2.5 text-xs"
                  >
                    {REFUND_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block font-semibold text-[#1F1B17]">
                    Internal note (optional)
                  </span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional reference note"
                    className="min-h-[38px] w-full rounded-lg border border-[#D0C4BE] bg-white px-2.5 text-xs"
                  />
                </label>
              </div>

              <label
                className={`flex items-center gap-2 text-xs ${
                  restockLocked ? "text-slate-400" : "text-[#1F1B17]"
                }`}
              >
                <input
                  type="checkbox"
                  disabled={restockLocked}
                  checked={restockItems}
                  onChange={(e) => setRestockItems(e.target.checked)}
                  className="h-4 w-4 accent-[#1E1B19]"
                />
                <span>
                  Restock eligible items
                  {restockLocked
                    ? " (locked — already committed & not QC-passed)"
                    : ""}
                </span>
              </label>
            </div>
          )}

          {/* COD Manual Payout sub-form */}
          {isCod && (hasInitiated || order.refundReviewRequired) && (
            <div className="space-y-3 rounded-xl border border-[#E5D9CC] bg-[#FFF8F5] p-3.5">
              <p className="font-bold text-[#1F1B17]">COD Manual Payout</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block font-semibold">Payout method</span>
                  <select
                    value={codPayoutMethod}
                    onChange={(e) =>
                      setCodPayoutMethod(
                        e.target.value as "upi" | "bank_transfer"
                      )
                    }
                    className="min-h-[38px] w-full rounded-lg border border-[#D0C4BE] bg-white px-2.5 text-xs"
                  >
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank transfer</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">
                    Transaction / UTR reference *
                  </span>
                  <input
                    value={codUtrRef}
                    onChange={(e) => setCodUtrRef(e.target.value)}
                    placeholder="e.g., UTR41234567890"
                    className="min-h-[38px] w-full rounded-lg border border-[#D0C4BE] bg-white px-2.5 font-mono text-xs"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[#5C534E]">
                Payout details are masked and audited upon viewing.
              </p>
            </div>
          )}

          {/* Refund History / Attempts */}
          <div>
            <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#5C534E]">
              Refund history ({refunds.length})
            </h4>
            {refunds.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#D0C4BE] bg-[#FFF8F5] p-3 text-center text-[#5C534E]">
                No refund attempts recorded for this order.
              </p>
            ) : (
              <ul className="space-y-2">
                {refunds.map((r) => (
                  <li
                    key={r.refundId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5D9CC] bg-white p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold tabular-nums text-[#1F1B17]">
                          {formatOrderINR(r.amount)}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${refundStatusBadge(
                            r.status
                          )}`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[10px] text-[#5C534E]">
                        {r.gatewayRefundId ?? r.refundId}
                      </p>
                      <p className="text-[10px] text-[#7A6F69]">
                        {formatOrderTimeIST(r.createdAt)} ·{" "}
                        {r.reasonCode.replace(/_/g, " ")}
                      </p>
                      {r.failureReason && (
                        <p className="mt-1 text-[10px] font-semibold text-[#BA1A1A]">
                          {r.failureReason}
                        </p>
                      )}
                      {r.rejectionReason && (
                        <p className="mt-1 text-[10px] font-medium text-slate-600">
                          Rejected: {r.rejectionReason}
                        </p>
                      )}
                    </div>

                    {r.status === "failed" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onRetryFailed(r)}
                        aria-label={`Retry refund ${r.refundId}`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D0C4BE] bg-[#FFF8F5] px-2.5 text-xs font-bold text-[#1F1B17] hover:bg-[#F5EDE8] disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Retry</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
