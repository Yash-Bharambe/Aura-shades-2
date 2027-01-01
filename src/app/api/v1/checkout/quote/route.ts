import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { buildServerQuote } from "@/lib/checkout/quote-service";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const customer = await getCurrentCustomer();
    const outcome = await buildServerQuote({
      items: body.items ?? [],
      paymentMethod: body.paymentMethod === "cod" ? "cod" : "prepaid",
      couponCode: body.couponCode ?? null,
      customerId: customer?.customerId ?? null,
      shippingState: body.shippingState,
      pincode: body.pincode,
      locale: body.locale === "hi" ? "hi" : "en",
    });

    if (!outcome.ok) {
      return NextResponse.json(
        { error: { code: outcome.code, message: outcome.message } },
        { status: outcome.status }
      );
    }

    return NextResponse.json({
      quote: outcome.quote,
      promoCoupon: outcome.promoCoupon,
      prepaidCoupon: outcome.prepaidCoupon,
      etaDays: outcome.etaDays,
    });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid request body." } },
      { status: 400 }
    );
  }
}