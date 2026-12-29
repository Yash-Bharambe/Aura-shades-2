import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  const { id } = await context.params;
  const ok = await usersRepo.deleteReview(customer.customerId, id);
  if (!ok) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Review not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
