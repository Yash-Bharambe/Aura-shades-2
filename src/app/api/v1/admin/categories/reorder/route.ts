import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo } from "@/lib/repos/catalog";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const orderedIds = Array.isArray(body?.orderedIds)
      ? body.orderedIds.map(String)
      : [];
    if (orderedIds.length === 0) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "orderedIds is required." } },
        { status: 400 }
      );
    }
    const categories = await catalogRepo.reorderCategories(orderedIds);
    return NextResponse.json({ categories });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid reorder request." } },
      { status: 400 }
    );
  }
}
