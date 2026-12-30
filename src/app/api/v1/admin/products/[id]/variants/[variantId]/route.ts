import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo } from "@/lib/repos/catalog";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; variantId: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id, variantId } = await context.params;
  try {
    const body = await req.json();
    const result = await catalogRepo.updateVariantInline(id, variantId, {
      price: body.price !== undefined ? Number(body.price) : undefined,
      mrp: body.mrp !== undefined ? Number(body.mrp) : undefined,
      availableStock:
        body.availableStock !== undefined
          ? Number(body.availableStock)
          : undefined,
      isAvailable:
        body.isAvailable !== undefined ? Boolean(body.isAvailable) : undefined,
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: result.error } },
        { status: result.status }
      );
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }
}
