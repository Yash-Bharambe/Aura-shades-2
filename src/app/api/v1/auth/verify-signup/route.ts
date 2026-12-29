import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie, toPublicCustomer } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mobile = String(body.mobile ?? "").trim();
    const code = String(body.code ?? "").trim();

    const ok = await usersRepo.verifyOtp(mobile, code, "signup");
    if (!ok) {
      return NextResponse.json(
        { error: { code: "OTP_INVALID", message: "Invalid or expired OTP code." } },
        { status: 400 }
      );
    }

    const existing = await usersRepo.findByEmailOrMobile(mobile);
    if (!existing) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Account not found." } },
        { status: 404 }
      );
    }

    const active = (await usersRepo.activateCustomer(existing.customerId)) ?? existing;
    const token = await usersRepo.createSession(active.customerId);

    const res = NextResponse.json({ customer: toPublicCustomer(active) });
    setSessionCookie(res, token);
    return res;
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "OTP verification failed." } },
      { status: 500 }
    );
  }
}
