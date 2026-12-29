import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function PUT(
  _req: NextRequest,
  context: { params: Promise<{ variantId: string }> }
) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  const { variantId } = await context.params;
  await usersRepo.addWishlist(customer.customerId, variantId);
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ variantId: string }> }
) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  const { variantId } = await context.params;
  await usersRepo.removeWishlist(customer.customerId, variantId);
  return NextResponse.json({ ok: true });
}
