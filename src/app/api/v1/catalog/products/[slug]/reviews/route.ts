import { NextRequest, NextResponse } from "next/server";
import { usersRepo } from "@/lib/repos/users";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const reviews = await usersRepo.listReviewsBySlug(slug);
  const count = reviews.length;
  const avg =
    count > 0
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(2))
      : 0;
  return NextResponse.json({ reviews, summary: { reviewCount: count, avgRating: avg } });
}
