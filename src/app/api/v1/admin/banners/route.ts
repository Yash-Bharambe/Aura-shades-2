import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { validateBanner } from "@/lib/admin/merchandising-validation";
import { fillMissingHindi } from "@/lib/admin/server-translation";
import { catalogRepo } from "@/lib/repos/catalog";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json({ banners: await catalogRepo.listBanners() });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const bannerInput = body?.banner ?? {};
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
        typeof bannerInput.ctaLabelHi === "string" ? bannerInput.ctaLabelHi : ""
      ),
    ]);
    const parsed = validateBanner(
      { ...bannerInput, titleHi, subtitleHi, ctaLabelHi },
      `ban-${randomUUID().slice(0, 8)}`
    );
    if (!parsed.ok) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: parsed.message } },
        { status: 400 }
      );
    }
    const banner = await catalogRepo.saveBanner(parsed.value);
    return NextResponse.json({ banner }, { status: 201 });
  } catch (error) {
    const invalidJson = error instanceof SyntaxError;
    return NextResponse.json(
      {
        error: {
          code: invalidJson ? "VALIDATION_FAILED" : "INTERNAL",
          message: invalidJson ? "Invalid request body." : "Could not save banner.",
        },
      },
      { status: invalidJson ? 400 : 500 }
    );
  }
}
