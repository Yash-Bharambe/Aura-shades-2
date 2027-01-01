import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateBanner } from "@/lib/admin/merchandising-validation";
import { fillMissingHindi } from "@/lib/admin/server-translation";
import { catalogRepo } from "@/lib/repos/catalog";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const existing = (await catalogRepo.listBanners()).find(
    (banner) => banner.bannerId === id
  );
  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Banner not found." } },
      { status: 404 }
    );
  }
  try {
    const body = await req.json();
    const bannerInput = { ...existing, ...(body?.banner ?? {}) };
    const [titleHi, subtitleHi, ctaLabelHi] = await Promise.all([
      fillMissingHindi(
        String(bannerInput.titleEn ?? ""),
        typeof bannerInput.titleHi === "string" ? bannerInput.titleHi : ""
      ),
      fillMissingHindi(
        String(bannerInput.subtitleEn ?? ""),
        typeof bannerInput.subtitleHi === "string" ? bannerInput.subtitleHi : ""
      ),
      fillMissingHindi(
        String(bannerInput.ctaLabelEn ?? ""),
        typeof bannerInput.ctaLabelHi === "string"
          ? bannerInput.ctaLabelHi
          : null
      ),
    ]);
    const parsed = validateBanner(
      { ...bannerInput, titleHi, subtitleHi, ctaLabelHi },
      existing.bannerId
    );
    if (!parsed.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: parsed.message } },
        { status: 400 }
      );
    }
    const banner = await catalogRepo.saveBanner(parsed.value);
    return NextResponse.json({ banner });
  } catch (error) {
    const invalidJson = error instanceof SyntaxError;
    return NextResponse.json(
      {
        error: {
          code: invalidJson ? "VALIDATION_FAILED" : "INTERNAL",
          message: invalidJson ? "Invalid request body." : "Could not update banner.",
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
  const deleted = await catalogRepo.deleteBanner(id);
  if (!deleted) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Banner not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
