import { randomInt, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { mockOtpProvider, mockPaymentProvider } from "@/lib/adapters/mock";
import { getCurrentCustomer } from "@/lib/auth";
import { paiseToDecimalString } from "@/lib/checkout/money";
import { buildServerQuote } from "@/lib/checkout/quote-service";
import { reserveOrderItems } from "@/lib/repos/order-stock";
import { InsufficientStockError } from "@/lib/repos/catalog";
import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";
import {
  CouponRepoError,
  couponRepo,
} from "@/lib/repos/coupons";
import {
  ordersRepo,
  type OrderAuditEvent,
  type ShippingAddressSnapshot,
  type StoredOrder,
} from "@/lib/repos/orders";
import { settingsRepo } from "@/lib/repos/settings";

function validateAddress(addr: Partial<ShippingAddressSnapshot>): string | null {
  if (!addr.recipient || addr.recipient.trim().length < 2) {
    return "Recipient name is required.";
  }
  if (!addr.mobile || !/^[6-9][0-9]{9}$/.test(addr.mobile.trim())) {
    return "Enter a valid 10-digit Indian mobile number.";
  }
  if (!addr.line1 || addr.line1.trim().length < 4) {
    return "Address line 1 is required.";
  }
  if (!addr.city || addr.city.trim().length < 2) {
    return "City is required.";
  }
  if (!addr.state || addr.state.trim().length < 2) {
    return "State is required.";
  }
  if (!addr.pincode || !/^[1-9][0-9]{5}$/.test(addr.pincode.trim())) {
    return "Enter a valid 6-digit Indian pincode.";
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    await expireOrdersAndReleaseCoupons();
    const body = await req.json();
    const address = (body.address ?? {}) as Partial<ShippingAddressSnapshot>;
    const addrError = validateAddress(address);
    if (addrError) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: addrError } },
        { status: 400 }
      );
    }

    const paymentMethod: "prepaid" | "cod" =
      body.paymentMethod === "cod" ? "cod" : "prepaid";
    const locale = body.locale === "hi" ? "hi" : "en";
    const settings = await settingsRepo.get();

    const outcome = await buildServerQuote({
      items: body.items ?? [],
      paymentMethod,
      couponCode: body.couponCode ?? null,
      shippingState: address.state,
      pincode: address.pincode,
      locale,
    });

    if (!outcome.ok) {
      return NextResponse.json(
        { error: { code: outcome.code, message: outcome.message } },
        { status: outcome.status }
      );
    }

    const { quote, promoCoupon, prepaidCoupon } = outcome;
    const couponApplications = [
      promoCoupon && quote.promoDiscountInclusivePaise > 0
        ? {
            couponId: promoCoupon.couponId,
            code: promoCoupon.code,
            kind: "promo" as const,
            discountAmount: paiseToDecimalString(
              quote.promoDiscountInclusivePaise
            ),
          }
        : null,
      prepaidCoupon && quote.prepaidDiscountInclusivePaise > 0
        ? {
            couponId: prepaidCoupon.couponId,
            code: prepaidCoupon.code,
            kind: "auto_prepaid" as const,
            discountAmount: paiseToDecimalString(
              quote.prepaidDiscountInclusivePaise
            ),
          }
        : null,
    ].filter((application) => application !== null);
    const expiresAt = new Date(
      Date.now() + settings.orderExpiryMinutes * 60_000
    ).toISOString();

    const onlineMethod =
      body.onlineMethod === "credit_card" || body.onlineMethod === "debit_card"
        ? body.onlineMethod
        : "upi";

    const mockCodOtp =
      paymentMethod === "cod" ? String(randomInt(100000, 999999)) : undefined;
    const customer = await getCurrentCustomer();

    const order = await ordersRepo.create({
      customerId: customer?.customerId,
      orderType: "standard",
      orderStatus: "pending_payment",
      paymentMethod,
      paymentMethodDetail: paymentMethod === "cod" ? "cod" : onlineMethod,
      paymentStatus: "pending",
      stockReservationStatus: "reservation_pending",
      gateway: paymentMethod === "cod" ? "cod" : "razorpay",
      gatewayOrderId: null,
      gatewayPaymentId: null,
      couponCodeSnapshot: promoCoupon?.code ?? null,
      couponApplications,
      prepaidDiscountAmount: paiseToDecimalString(
        quote.prepaidDiscountInclusivePaise
      ),
      subtotalAmount: paiseToDecimalString(quote.subtotalAmountPaise),
      discountAmount: paiseToDecimalString(quote.discountAmountPaise),
      shippingFee: paiseToDecimalString(quote.shippingFeePaise),
      codFeeAmount: paiseToDecimalString(quote.codFeeAmountPaise),
      taxAmount: paiseToDecimalString(quote.taxAmountPaise),
      cgstAmount: paiseToDecimalString(quote.cgstAmountPaise),
      sgstAmount: paiseToDecimalString(quote.sgstAmountPaise),
      igstAmount: paiseToDecimalString(quote.igstAmountPaise),
      totalAmount: paiseToDecimalString(quote.totalAmountPaise),
      gstType: quote.gstType,
      dispatchStateSnapshot: quote.dispatchState,
      shippingAddressSnapshot: {
        recipient: address.recipient!.trim(),
        mobile: address.mobile!.trim(),
        line1: address.line1!.trim(),
        line2: address.line2?.trim() || undefined,
        landmark: address.landmark?.trim() || undefined,
        city: address.city!.trim(),
        state: address.state!.trim(),
        pincode: address.pincode!.trim(),
      },
      locale,
      mockCodOtp,
      items: quote.lines.map((l) => ({
        orderItemId: randomUUID(),
        productVariantId: l.productVariantId,
        skuSnapshot: l.sku,
        productNameSnapshot: l.productName,
        hsnCodeSnapshot: l.hsnCode,
        quantity: l.quantity,
        unitMrp: paiseToDecimalString(l.unitMrpPaise),
        unitPrice: paiseToDecimalString(l.unitPricePaise),
        discountShare: paiseToDecimalString(l.discountSharePaise),
        gstRate: l.gstRate.toFixed(2),
        taxAmount: paiseToDecimalString(l.lineTaxPaise),
        lineTotal: paiseToDecimalString(l.lineTotalPaise),
      })),
      expiresAt,
    }, settings.orderNumberPrefix);
    try {
      await couponRepo.claimForOrder(
        order.orderId,
        customer?.customerId ?? `guest:${address.mobile!.trim()}`,
        couponApplications.map((application) => application.couponId)
      );
    } catch (error) {
      if (!(error instanceof CouponRepoError)) throw error;
      const event: OrderAuditEvent = {
        eventId: randomUUID(),
        timestamp: new Date().toISOString(),
        action: "coupon_claim_failed",
        fromStatus: "pending_payment",
        toStatus: "cancelled",
        note: error.message,
        actor: "system",
      };
      await ordersRepo.updateIfUnchanged(order.orderId, order.updatedAt, {
        orderStatus: "cancelled",
        cancelReason: "coupon_claim_failed",
        expiresAt: null,
        statusHistory: [...(order.statusHistory ?? []), event],
      });
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: 409 }
      );
    }

    let reservedOrder: StoredOrder;
    try {
      reservedOrder = await reserveOrderItems(order);
    } catch (error) {
      if (error instanceof InsufficientStockError) {
        const latest = await ordersRepo.findById(order.orderId);
        if (!latest) throw new Error("Order disappeared after stock reservation failed.");
        const event: OrderAuditEvent = {
          eventId: randomUUID(),
          timestamp: new Date().toISOString(),
          action: "stock_reservation_failed",
          fromStatus: "pending_payment",
          toStatus: "cancelled",
          note: error.message,
          actor: "system",
        };
        const failed = await ordersRepo.updateIfUnchanged(
          latest.orderId,
          latest.updatedAt,
          {
            orderStatus: "cancelled",
            paymentStatus:
              paymentMethod === "prepaid" ? "failed" : "pending",
            stockReservationStatus: "reservation_failed",
            cancelReason: "stock_reservation_failed",
            expiresAt: null,
            statusHistory: [...(latest.statusHistory ?? []), event],
          }
        );
        const failedOrder =
          failed.status === "updated"
            ? failed.order
            : await ordersRepo.findById(latest.orderId);
        if (failed.status === "updated" || failedOrder?.orderStatus === "cancelled") {
          try {
            await couponRepo.releaseForOrder(order.orderId);
          } catch (releaseError) {
            return NextResponse.json(
              {
                error: {
                  code: "COUPON_RELEASE_PENDING",
                  message:
                    releaseError instanceof Error
                      ? releaseError.message
                      : "Coupon release needs retry.",
                },
                order: failedOrder,
              },
              { status: 503 }
            );
          }
        } else {
          return NextResponse.json(
            {
              error: {
                code: "ORDER_CHANGED",
                message: "Order changed while stock reservation failed.",
              },
              order: failedOrder,
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          {
            error: {
              code: "INSUFFICIENT_STOCK",
              message: "An item sold out during checkout. Refresh your cart.",
            },
            order: failedOrder,
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          error: {
            code: "STOCK_RESERVATION_PENDING",
            message: "Stock could not be reserved. Do not retry payment; contact support.",
          },
          orderId: order.orderId,
        },
        { status: 503 }
      );
    }

    if (paymentMethod === "prepaid") {
      const { providerOrderId } = await mockPaymentProvider.createOrder({
        orderId: order.orderId,
        amountPaise: quote.totalAmountPaise,
        currency: "INR",
      });

      const updated = await ordersRepo.update(reservedOrder.orderId, {
        gatewayOrderId: providerOrderId,
      });

      return NextResponse.json(
        {
          order: updated ?? reservedOrder,
          razorpay: {
            keyId: "rzp_test_mock_key",
            orderId: providerOrderId,
            amount: quote.totalAmountPaise,
            currency: "INR",
          },
        },
        { status: 201 }
      );
    }

    // COD: trigger mock OTP
    if (mockCodOtp) {
      await mockOtpProvider.sendOtp(address.mobile!.trim(), mockCodOtp, locale);
    }

    return NextResponse.json(
      {
        order: reservedOrder,
        otpRequired: true,
        devMockOtp: mockCodOtp, // Shown in UI ONLY during Steps 1-4 local MVP
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Could not create checkout order:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not create order." } },
      { status: 500 }
    );
  }
}
