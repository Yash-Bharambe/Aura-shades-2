import { NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { ordersRepo } from "@/lib/repos/orders";

export async function GET() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  const orders = await ordersRepo.listByCustomer(customer.customerId);
  return NextResponse.json({ orders });
}
