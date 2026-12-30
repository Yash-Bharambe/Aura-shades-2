import { NextRequest, NextResponse } from "next/server";
import { getAdminActor, requireAdmin } from "@/lib/admin-auth";
import { usersRepo } from "@/lib/repos/users";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(
  req: NextRequest,
  context: RouteContext
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: { action?: unknown; rejectionReason?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
      { status: 400 }
    );
  }

  if (body.action !== "reject" && body.action !== "restore") {
    return NextResponse.json(
      { error: { code: "INVALID_ACTION", message: "Choose reject or restore." } },
      { status: 400 }
    );
  }
  const rejectionReason =
    typeof body.rejectionReason === "string" ? body.rejectionReason.trim() : "";
  if (body.action === "reject" && !rejectionReason) {
    return NextResponse.json(
      {
        error: {
          code: "REJECTION_REASON_REQUIRED",
          message: "A rejection reason is required.",
        },
      },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const result = await usersRepo.moderateReview(
    id,
    body.action,
    getAdminActor(),
    rejectionReason
  );
  if (!result.ok) {
    const status = result.code === "NOT_FOUND" ? 404 : 409;
    return NextResponse.json(
      { error: { code: result.code, message: "Review could not be moderated." } },
      { status }
    );
  }
  return NextResponse.json({ review: result.review });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const ok = await usersRepo.adminDeleteReview(id, getAdminActor());
  if (!ok) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Review not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
