import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { SEED_PRODUCTS } from "@/lib/data/seed";
import { ordersRepo } from "@/lib/repos/orders";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Please log in to write a review." } },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const productSlug = String(body.productSlug ?? "").trim();
    const rating = Number(body.rating);
    const title = String(body.title ?? "").trim();
    const comment = String(body.comment ?? "").trim();
    const locale = body.locale === "hi" ? "hi" : "en";

    const product = SEED_PRODUCTS.find((p) => p.slug === productSlug);
    if (!product) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 }
      );
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Rating must be 1 to 5 stars." } },
        { status: 400 }
      );
    }
    if (!title && !comment) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Add a review title or comment." } },
        { status: 400 }
      );
    }

    // Server determines verified-purchase badge (SRS FR-REV-02)
    const customerOrders = await ordersRepo.listByCustomer(customer.customerId);
    const verifiedOrder = customerOrders
      .filter(
        (order) =>
          order.orderStatus === "delivered" &&
          order.items.some((item) =>
            product.variants.some(
              (variant) => variant.productVariantId === item.productVariantId
            )
          )
      )
      .sort((a, b) => b.placedAt.localeCompare(a.placedAt))[0];

    const outcome = await usersRepo.addReview({
      productId: product.productId,
      productSlug: product.slug,
      customerId: customer.customerId,
      customerName: customer.name,
      rating,
      title,
      comment,
      locale,
      isVerifiedPurchase: Boolean(verifiedOrder),
      verifiedOrderId: verifiedOrder?.orderId ?? null,
    });

    if (!outcome.ok) {
      return NextResponse.json(
        { error: { code: "REVIEW_EXISTS", message: "You have already reviewed this product." } },
        { status: 409 }
      );
    }

    return NextResponse.json({ review: outcome.review }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not submit review." } },
      { status: 500 }
    );
  }
}
