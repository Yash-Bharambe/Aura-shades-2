import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie, toPublicCustomer } from "@/lib/auth";
import { usersRepo, verifyPassword } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier ?? "").trim();
    const password = String(body.password ?? "");

    if (!identifier || !password) {
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid email/mobile or password." } },
        { status: 401 }
      );
    }

    const customer = await usersRepo.findByEmailOrMobile(identifier);
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid email/mobile or password." } },
        { status: 401 }
      );
    }

    if (!customer.isActive) {
      return NextResponse.json(
        { error: { code: "ACCOUNT_NOT_VERIFIED", message: "Please verify your mobile OTP first." } },
        { status: 403 }
      );
    }

    const token = await usersRepo.createSession(customer.customerId);
    const res = NextResponse.json({ customer: toPublicCustomer(customer) });
    setSessionCookie(res, token);
    return res;
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Login failed." } },
      { status: 500 }
    );
  }
}
