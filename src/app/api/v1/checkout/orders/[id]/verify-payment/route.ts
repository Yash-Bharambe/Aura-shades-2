import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { mockPaymentProvider } from "@/lib/adapters/mock";
import { releaseOrderReservation } from "@/lib/repos/order-stock";
import { couponRepo } from "@/lib/repos/coupons";
import { inrToPaise, refundRepo } from "@/lib/repos/refunds";
import {
  ordersRepo,
  type OrderAuditEvent,
  type StoredOrder,
} from "@/lib/repos/orders";

function makeCaptureEvent(paymentId: string, late: boolean): OrderAuditEvent {
  return {
    eventId: randomUUID(),
    timestamp: new Date().toISOString(),
    action: late ? "late_payment_captured_refund_required" : "payment_captured",
    note: late
      ? `Late mock Razorpay capture · ${paymentId}; full refund review required.`
      : `Mock Razorpay capture · ${paymentId}`,
    actor: "system",
  };
}

async function recordLateCapture(
  orderId: string,
  paymentId: string,
  methodDetail: "upi" | "credit_card" | "debit_card"
): Promise<
  | {
      order: StoredOrder;
      stockReleaseError?: string;
      couponReleaseError?: string;
    }
  | null
> {
  let latest = await ordersRepo.findById(orderId);
  if (!latest) return null;
  if (
    latest.paymentStatus === "paid" &&
    latest.gatewayPaymentId === paymentId &&
    latest.refundReviewRequired
  ) {
    // Continue below so an interrupted reservation release can be resumed.
  } else {
    const event = makeCaptureEvent(paymentId, true);
    const update = await ordersRepo.updateIfUnchanged(latest.orderId, latest.updatedAt, {
      orderStatus: "cancelled",
      paymentStatus: "paid",
      paymentMethodDetail: methodDetail,
      gatewayPaymentId: paymentId,
      refundReviewRequired: true,
      refundStatus: "pending",
      cancelReason: latest.cancelReason ?? "checkout_expired",
      expiresAt: null,
      statusHistory: [...(latest.statusHistory ?? []), event],
    });
    if (update.status === "updated") latest = update.order;
    else {
      latest = await ordersRepo.findById(orderId);
      if (
        !latest ||
        latest.paymentStatus !== "paid" ||
        latest.gatewayPaymentId !== paymentId ||
        !latest.refundReviewRequired
      ) {
        return null;
      }
    }
  }
  const fullPaise = inrToPaise(latest.totalAmount);
  if (fullPaise > 0) {
    await refundRepo.createRefund({
      order: latest,
      amountPaise: fullPaise,
      reasonCode: "late_capture",
      note: `Late payment captured (${paymentId}) on cancelled/expired order; full refund initiated.`,
      idempotencyKey: `late-capture-${latest.orderId}-${paymentId}`,
      actorType: "system",
    });
  }
  try {
    await couponRepo.releaseForOrder(orderId);
  } catch (error) {
    return {
      order: latest,
      couponReleaseError:
        error instanceof Error ? error.message : "Coupon release is pending.",
    };
  }
  if (latest.stockReservationStatus !== "legacy_unreserved") {
    try {
      await releaseOrderReservation(latest);
    } catch (error) {
      const current = await ordersRepo.findById(orderId);
      return {
        order: current ?? latest,
        stockReleaseError:
          error instanceof Error ? error.message : "Stock release is pending.",
      };
    }
    latest = (await ordersRepo.findById(orderId)) ?? latest;
  }
  return { order: latest };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const order = await ordersRepo.findById(id);

    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 }
      );
    }

    if (order.orderStatus === "confirmed" && order.paymentStatus === "paid") {
      return NextResponse.json({ order });
    }
    if (order.paymentMethod !== "prepaid") {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_PAYMENT_STATE",
            message: "Payment cannot be recorded for this order state.",
          },
        },
        { status: 409 }
      );
    }

    const razorpayOrderId = String(body.razorpayOrderId ?? "");
    const razorpayPaymentId = String(body.razorpayPaymentId ?? "");
    const valid = await mockPaymentProvider.verifyCallback({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature: String(body.razorpaySignature ?? ""),
    });

    if (!valid || !order.gatewayOrderId || razorpayOrderId !== order.gatewayOrderId) {
      return NextResponse.json(
        {
          error: {
            code: "PAYMENT_SIGNATURE_INVALID",
            message: "Mock payment signature verification failed.",
          },
        },
        { status: 400 }
      );
    }

    const methodDetail =
      body.method === "credit_card" || body.method === "debit_card"
        ? body.method
        : "upi";
    const expired =
      order.orderStatus === "cancelled" ||
      order.orderStatus !== "pending_payment" ||
      (order.expiresAt !== null &&
        new Date(order.expiresAt).getTime() <= Date.now());
    if (expired) {
      const lateCapture = await recordLateCapture(
        order.orderId,
        razorpayPaymentId,
        methodDetail
      );
      if (!lateCapture) {
        return NextResponse.json(
          {
            error: {
              code: "ORDER_CHANGED",
              message: "Captured payment needs review; refresh the order before continuing.",
            },
          },
          { status: 409 }
        );
      }
      if (lateCapture.stockReleaseError) {
        return NextResponse.json(
          {
            order: lateCapture.order,
            error: {
              code: "STOCK_RELEASE_PENDING",
              message: `Payment captured and flagged for a full refund; ${lateCapture.stockReleaseError}`,
            },
          },
          { status: 503 }
        );
      }
      if (lateCapture.couponReleaseError) {
        return NextResponse.json(
          {
            order: lateCapture.order,
            error: {
              code: "COUPON_RELEASE_PENDING",
              message: `Payment captured and flagged for a full refund; ${lateCapture.couponReleaseError}`,
            },
          },
          { status: 503 }
        );
      }
      return NextResponse.json({
        order: lateCapture.order,
        warning: "Payment was captured after expiry and is flagged for a full refund.",
      });
    }

    const paymentEvent = makeCaptureEvent(razorpayPaymentId, false);

    const update = await ordersRepo.updateIfUnchanged(order.orderId, order.updatedAt, {
      orderStatus: "confirmed",
      paymentStatus: "paid",
      paymentMethodDetail: methodDetail,
      gatewayPaymentId: razorpayPaymentId,
      expiresAt: null,
      statusHistory: [...(order.statusHistory ?? []), paymentEvent],
    });
    if (update.status !== "updated") {
      const latest = await ordersRepo.findById(order.orderId);
      if (latest?.orderStatus === "confirmed" && latest.paymentStatus === "paid") {
        return NextResponse.json({ order: latest });
      }
      if (latest?.orderStatus === "cancelled") {
        const lateCapture = await recordLateCapture(
          latest.orderId,
          razorpayPaymentId,
          methodDetail
        );
        if (lateCapture) {
          if (lateCapture.stockReleaseError) {
            return NextResponse.json(
              {
                order: lateCapture.order,
                error: {
                  code: "STOCK_RELEASE_PENDING",
                  message: `Payment captured and flagged for a full refund; ${lateCapture.stockReleaseError}`,
                },
              },
              { status: 503 }
            );
          }
          if (lateCapture.couponReleaseError) {
            return NextResponse.json(
              {
                order: lateCapture.order,
                error: {
                  code: "COUPON_RELEASE_PENDING",
                  message: `Payment captured and flagged for a full refund; ${lateCapture.couponReleaseError}`,
                },
              },
              { status: 503 }
            );
          }
          return NextResponse.json({ order: lateCapture.order });
        }
      }
      return NextResponse.json(
        {
          error: {
            code: "ORDER_CHANGED",
            message: "Order changed while payment was being verified.",
          },
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ order: update.order });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid payment payload." } },
      { status: 400 }
    );
  }
}
