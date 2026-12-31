import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { usersRepo, type CustomerRecord } from "@/lib/repos/users";

export const SESSION_COOKIE_NAME = "aura_session";
export const PASSWORD_RESET_COOKIE_NAME = "aura_password_reset";

export function setPasswordResetCookie(res: NextResponse, token: string): void {
  res.cookies.set(PASSWORD_RESET_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/api/v1/auth/password-reset",
    maxAge: 10 * 60,
  });
}

export function clearPasswordResetCookie(res: NextResponse): void {
  res.cookies.set(PASSWORD_RESET_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/api/v1/auth/password-reset",
    maxAge: 0,
  });
}

export function toPublicCustomer(c: CustomerRecord) {
  return {
    customerId: c.customerId,
    name: c.name,
    mobile: c.mobile,
    email: c.email,
    mobileVerified: Boolean(c.mobileVerifiedAt),
    emailVerified: Boolean(c.emailVerifiedAt),
    whatsappOptIn: c.whatsappOptIn,
    createdAt: c.createdAt,
  };
}

export async function getCurrentCustomer(): Promise<CustomerRecord | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return usersRepo.getSessionCustomer(token);
}

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
