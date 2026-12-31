import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { mockOtpProvider } from "@/lib/adapters/mock";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  if (String(process.env.NODE_ENV) === "production") {
    return NextResponse.json(
      { error: { code: "OTP_PROVIDER_UNAVAILABLE", message: "OTP delivery is not configured." } },
      { status: 503 }
    );
  }
  try {
    const body = await req.json();
    const mobile = String(body.mobile ?? "").trim();
    const locale = body.locale === "hi" ? "hi" : "en";
    let email = String(body.email ?? "").trim().toLowerCase();

    if (!email && mobile) {
      const customer = await usersRepo.findByEmailOrMobile(mobile);
      if (!customer || customer.isActive) {
        return NextResponse.json(
          { error: { code: "SIGNUP_NOT_PENDING", message: "Pending signup not found." } },
          { status: 404 }
        );
      }
      email = customer.email;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid email address." } },
        { status: 400 }
      );
    }

    const existingCustomer = await usersRepo.findByEmailOrMobile(email);
    if (existingCustomer?.isActive) {
      return NextResponse.json(
        { error: { code: "ALREADY_EXISTS", message: "An account with this email already exists." } },
        { status: 409 }
      );
    }

    const code = String(randomInt(100000, 999999));
    await usersRepo.createOtp(email, code, "signup_email", "email");
    await mockOtpProvider.sendOtp(email, code, locale, "email");

    return NextResponse.json({
      otpRequired: true,
      ...(String(process.env.NODE_ENV) !== "production"
        ? { devMockOtp: code }
        : {}),
    });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not send email verification code." } },
      { status: 500 }
    );
  }
}
