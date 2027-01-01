import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateCategory } from "@/lib/admin/merchandising-validation";
import { fillMissingHindi } from "@/lib/admin/server-translation";
import { catalogRepo } from "@/lib/repos/catalog";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const existing = (await catalogRepo.listCategories()).find(
    (category) => category.categoryId === id
  );
  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Category not found." } },
      { status: 404 }
    );
  }
  try {
    const body = await req.json();
    const input = body?.category ?? {};
    if (input.slug !== undefined && input.slug !== existing.slug) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Category slugs cannot be changed." } },
        { status: 400 }
      );
    }
    const parsed = validateCategory(
      {
        ...existing,
        ...input,
        slug: existing.slug,
        nameHi: await fillMissingHindi(
          String(input.nameEn ?? existing.nameEn),
          typeof input.nameHi === "string" ? input.nameHi : existing.nameHi
        ),
      },
      existing.categoryId
    );
    if (!parsed.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: parsed.message } },
        { status: 400 }
      );
    }
    const category = await catalogRepo.saveCategory(parsed.value);
    return NextResponse.json({ category });
  } catch (error) {
    const invalidJson = error instanceof SyntaxError;
    return NextResponse.json(
      {
        error: {
          code: invalidJson ? "VALIDATION_FAILED" : "INTERNAL",
          message: invalidJson ? "Invalid request body." : "Could not update category.",
        },
      },
      { status: invalidJson ? 400 : 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const result = await catalogRepo.deleteCategory(id);
  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Category not found." } },
        { status: 404 }
      );
    }
    return NextResponse.json(
      {
        error: {
          code: "CATEGORY_IN_USE",
          message: `Cannot delete: ${result.productCount} product(s) are assigned to this category.`,
        },
      },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
