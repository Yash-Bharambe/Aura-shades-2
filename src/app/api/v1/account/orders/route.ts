import { NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { expirePendingOrders } from "@/lib/repos/order-stock";
import { ordersRepo } from "@/lib/repos/orders";

export async function GET() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  await expirePendingOrders();
  const orders = await ordersRepo.listByCustomer(customer.customerId);
  return NextResponse.json({ orders });
}
