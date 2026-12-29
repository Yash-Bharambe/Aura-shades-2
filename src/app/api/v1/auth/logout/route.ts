import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clearSessionCookie, SESSION_COOKIE_NAME } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await usersRepo.revokeSession(token);
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
