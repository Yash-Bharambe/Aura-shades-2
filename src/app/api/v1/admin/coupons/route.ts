import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateCoupon } from "@/lib/admin/merchandising-validation";
import { fillMissingHindi } from "@/lib/admin/server-translation";
import {
  CouponRepoError,
  couponRepo,
} from "@/lib/repos/coupons";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const [coupons, usageCounts] = await Promise.all([
    couponRepo.list(),
    couponRepo.listRedemptionCounts(),
  ]);
  return NextResponse.json({
    coupons,
    usageCounts,
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const couponInput = body?.coupon ?? {};
    const parsed = validateCoupon(
      {
        ...couponInput,
        descriptionHi: await fillMissingHindi(
          String(couponInput.descriptionEn ?? ""),
          typeof couponInput.descriptionHi === "string"
            ? couponInput.descriptionHi
            : ""
        ),
      },
      `cpn-${randomUUID().slice(0, 8)}`
    );
    if (!parsed.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: parsed.message } },
        { status: 400 }
      );
    }
    const coupon = await couponRepo.save(parsed.value);
    return NextResponse.json({ coupon }, { status: 201 });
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
      { error: { code: "INTERNAL", message: "Could not save coupon." } },
      { status: 500 }
    );
  }
}