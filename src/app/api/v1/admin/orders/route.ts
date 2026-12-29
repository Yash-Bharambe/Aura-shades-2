import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ordersRepo } from "@/lib/repos/orders";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const orders = await ordersRepo.listAll();
  return NextResponse.json({ orders });
}
