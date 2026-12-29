import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { settingsRepo } from "@/lib/repos/settings";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const settings = await settingsRepo.get();
  return NextResponse.json({ settings });
}

export async function PATCH(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const updated = await settingsRepo.update({
      codMaxOrderValue:
        body.codMaxOrderValue !== undefined
          ? Math.max(0, Number(body.codMaxOrderValue))
          : undefined,
      codHandlingFee:
        body.codHandlingFee !== undefined
          ? Math.max(0, Number(body.codHandlingFee))
          : undefined,
      fallbackShippingFee:
        body.fallbackShippingFee !== undefined
          ? Math.max(0, Number(body.fallbackShippingFee))
          : undefined,
      orderExpiryMinutes:
        body.orderExpiryMinutes !== undefined
          ? Math.max(5, Number(body.orderExpiryMinutes))
          : undefined,
      returnWindowDays:
        body.returnWindowDays !== undefined
          ? Math.max(1, Number(body.returnWindowDays))
          : undefined,
      autoApproveRefunds:
        body.autoApproveRefunds !== undefined
          ? Boolean(body.autoApproveRefunds)
          : undefined,
    });
    return NextResponse.json({ settings: updated });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid settings." } },
      { status: 400 }
    );
  }
}
