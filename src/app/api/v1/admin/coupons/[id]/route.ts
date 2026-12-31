import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateCoupon } from "@/lib/admin/merchandising-validation";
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
    const parsed = validateCoupon(
      { ...existing, ...(body?.coupon ?? {}) },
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
