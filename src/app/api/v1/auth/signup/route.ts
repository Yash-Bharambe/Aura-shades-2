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
    if (
      body.channel !== undefined &&
      body.channel !== "mobile" &&
      body.channel !== "email"
    ) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Choose a verification channel." } },
        { status: 400 }
      );
    }

    const channel = body.channel === "email" ? "email" : "mobile";
    const locale = body.locale === "hi" ? "hi" : "en";
    const target =
      channel === "email"
        ? String(body.email ?? "").trim().toLowerCase()
        : String(body.mobile ?? "").trim();

    if (channel === "mobile" && !/^[6-9][0-9]{9}$/.test(target)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid 10-digit Indian mobile number." } },
        { status: 400 }
      );
    }
    if (channel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid email address." } },
        { status: 400 }
      );
    }

    const existingCustomer = await usersRepo.findByEmailOrMobile(target);
    if (existingCustomer?.isActive) {
      return NextResponse.json(
        { error: { code: "ALREADY_EXISTS", message: "An account with this email or mobile already exists." } },
        { status: 409 }
      );
    }

    const code = String(randomInt(100000, 999999));
    await usersRepo.createOtp(
      target,
      code,
      channel === "email" ? "signup_email" : "signup_mobile",
      channel
    );
    await mockOtpProvider.sendOtp(target, code, locale, channel);

    return NextResponse.json(
      {
        channel,
        target,
        otpRequired: true,
        ...(String(process.env.NODE_ENV) !== "production"
          ? { devMockOtp: code }
          : {}),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Signup failed." } },
      { status: 500 }
    );
  }
}
