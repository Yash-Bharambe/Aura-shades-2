import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateCoupon } from "@/lib/admin/merchandising-validation";
import { fillMissingHindi } from "@/lib/admin/server-translation";
import {
  CouponRepoError,
  couponRepo,
} from "@/lib/repos/coupons";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const existing = (await couponRepo.list()).find(
    (coupon) => coupon.couponId === id
  );
  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Coupon not found." } },
      { status: 404 }
    );
  }
  try {
    const body = await req.json();
    const input = (body?.coupon ?? {}) as Record<string, unknown>;
    const used = await couponRepo.hasBeenUsed(existing.couponId);

    if (used) {
      if (
        typeof input.code === "string" &&
        input.code.trim().toUpperCase() !== existing.code
      ) {
        return NextResponse.json(
          {
            error: {
              code: "VALIDATION_FAILED",
              message: "Coupon code cannot be changed after first use.",
            },
          },
          { status: 400 }
        );
      }
      if (
        typeof input.discountType === "string" &&
        input.discountType !== existing.discountType
      ) {
        return NextResponse.json(
          {
            error: {
              code: "VALIDATION_FAILED",
              message: "Discount type cannot be changed after first use.",
            },
          },
          { status: 400 }
        );
      }
    }

    const parsed = validateCoupon(
      {
        ...existing,
        ...input,
        descriptionHi: await fillMissingHindi(
          String(input.descriptionEn ?? existing.descriptionEn),
          typeof input.descriptionHi === "string"
            ? input.descriptionHi
            : existing.descriptionHi
        ),
        ...(used ? { code: existing.code, discountType: existing.discountType } : {}),
      },
      existing.couponId
    );
    if (!parsed.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: parsed.message } },
        { status: 400 }
      );
    }
    const coupon = await couponRepo.save(parsed.value);
    return NextResponse.json({ coupon });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Invalid request body." } },
        { status: 400 }
      );
    }
    if (error instanceof CouponRepoError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not update coupon." } },
      { status: 500 }
    );
  }
}