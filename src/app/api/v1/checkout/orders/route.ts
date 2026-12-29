import { randomInt, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { mockOtpProvider, mockPaymentProvider } from "@/lib/adapters/mock";
import { getCurrentCustomer } from "@/lib/auth";
import { APP_SETTINGS } from "@/lib/checkout/constants";
import { paiseToDecimalString } from "@/lib/checkout/money";
import { buildServerQuote } from "@/lib/checkout/quote-service";
import { ordersRepo, type ShippingAddressSnapshot } from "@/lib/repos/orders";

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

    const outcome = await buildServerQuote({
      items: body.items ?? [],
      paymentMethod,
      couponCode: body.couponCode ?? null,
      shippingState: address.state,
      pincode: address.pincode,
    });

    if (!outcome.ok) {
      return NextResponse.json(
        { error: { code: outcome.code, message: outcome.message } },
        { status: outcome.status }
      );
    }

    const { quote, promoCoupon } = outcome;
    const expiresAt = new Date(
      Date.now() + APP_SETTINGS.orderExpiryMinutes * 60_000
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
      gateway: paymentMethod === "cod" ? "cod" : "razorpay",
      gatewayOrderId: null,
      gatewayPaymentId: null,
      couponCodeSnapshot: promoCoupon?.code ?? null,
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
    });

    if (paymentMethod === "prepaid") {
      const { providerOrderId } = await mockPaymentProvider.createOrder({
        orderId: order.orderId,
        amountPaise: quote.totalAmountPaise,
        currency: "INR",
      });

      const updated = await ordersRepo.update(order.orderId, {
        gatewayOrderId: providerOrderId,
      });

      return NextResponse.json(
        {
          order: updated ?? order,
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
        order,
        otpRequired: true,
        devMockOtp: mockCodOtp, // Shown in UI ONLY during Steps 1-4 local MVP
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not create order." } },
      { status: 500 }
    );
  }
}
