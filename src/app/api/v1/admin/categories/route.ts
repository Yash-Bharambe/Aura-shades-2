import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateCategory } from "@/lib/admin/merchandising-validation";
import { fillMissingHindi } from "@/lib/admin/server-translation";
import { catalogRepo } from "@/lib/repos/catalog";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const [categories, productCounts] = await Promise.all([
    catalogRepo.listCategories(),
    catalogRepo.getCategoryProductCounts(),
  ]);
  return NextResponse.json({ categories, productCounts });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const categoryInput = body?.category ?? {};
    const parsed = validateCategory(
      {
        ...categoryInput,
        nameHi: await fillMissingHindi(
          String(categoryInput.nameEn ?? ""),
          typeof categoryInput.nameHi === "string" ? categoryInput.nameHi : ""
        ),
      },
      `cat-${randomUUID().slice(0, 8)}`
    );
    if (!parsed.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: parsed.message } },
        { status: 400 }
      );
    }
    const category = await catalogRepo.saveCategory(parsed.value);
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    const duplicate = error instanceof Error && error.message === "DUPLICATE_SLUG";
    const invalidJson = error instanceof SyntaxError;
    return NextResponse.json(
      {
        error: {
          code: duplicate
            ? "DUPLICATE_SLUG"
            : invalidJson
              ? "VALIDATION_FAILED"
              : "INTERNAL",
          message: duplicate
            ? "Category slug already exists."
            : invalidJson
              ? "Invalid request body."
              : "Could not save category.",
        },
      },
      { status: duplicate ? 409 : invalidJson ? 400 : 500 }
    );
  }
}
