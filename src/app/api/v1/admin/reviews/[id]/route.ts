import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { usersRepo } from "@/lib/repos/users";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const ok = await usersRepo.adminDeleteReview(id);
  if (!ok) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Review not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
