import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { usersRepo } from "@/lib/repos/users";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const reviews = await usersRepo.listAllReviews();
  return NextResponse.json({ reviews });
}
