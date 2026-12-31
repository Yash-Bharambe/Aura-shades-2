import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { mockOtpProvider } from "@/lib/adapters/mock";
import { getCurrentCustomer } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  if (String(process.env.NODE_ENV) === "production") {
    return NextResponse.json(
      { error: { code: "OTP_PROVIDER_UNAVAILABLE", message: "OTP delivery is not configured." } },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    if (body.channel !== "email" && body.channel !== "mobile") {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Choose an email or mobile verification channel." } },
        { status: 400 }
      );
    }
    const channel = body.channel;
    const value = String(body.value ?? "").trim();
    const locale = body.locale === "hi" ? "hi" : "en";
    const target = channel === "email" ? value.toLowerCase() : value;
    const currentTarget =
      channel === "email" ? customer.email.toLowerCase() : customer.mobile;

    if (
      channel === "email"
        ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)
        : !/^[6-9][0-9]{9}$/.test(target)
    ) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid email address or mobile number." } },
        { status: 400 }
      );
    }
    if (target === currentTarget) {
      return NextResponse.json(
        { error: { code: "UNCHANGED", message: "Enter a different value to request verification." } },
        { status: 400 }
      );
    }

    const existing = await usersRepo.findByEmailOrMobile(target);
    if (existing && existing.customerId !== customer.customerId) {
      return NextResponse.json(
        { error: { code: "ALREADY_EXISTS", message: "That email or mobile number is already in use." } },
        { status: 409 }
      );
    }

    const code = String(randomInt(100000, 999999));
    const purpose = channel === "email" ? "profile_email" : "profile_mobile";
    await usersRepo.createOtp(target, code, purpose, channel);
    await mockOtpProvider.sendOtp(target, code, locale, channel);

    return NextResponse.json({
      sent: true,
      ...(String(process.env.NODE_ENV) !== "production"
        ? { devMockOtp: code }
        : {}),
    });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not send verification code." } },
      { status: 500 }
    );
  }
}
