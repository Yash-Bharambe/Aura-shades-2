import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { mockOtpProvider } from "@/lib/adapters/mock";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const mobile = String(body.mobile ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const whatsappOptIn = Boolean(body.whatsappOptIn);
    const locale = body.locale === "hi" ? "hi" : "en";

    if (name.length < 2) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Full name is required." } },
        { status: 400 }
      );
    }
    if (!/^[6-9][0-9]{9}$/.test(mobile)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid 10-digit Indian mobile number." } },
        { status: 400 }
      );
    }
    if (!email.includes("@")) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid email address." } },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Password must be at least 8 characters." } },
        { status: 400 }
      );
    }

    const existingEmail = await usersRepo.findByEmailOrMobile(email);
    const existingMobile = await usersRepo.findByEmailOrMobile(mobile);
    if (
      (existingEmail && existingEmail.isActive) ||
      (existingMobile && existingMobile.isActive)
    ) {
      return NextResponse.json(
        { error: { code: "ALREADY_EXISTS", message: "An account with this email or mobile already exists." } },
        { status: 409 }
      );
    }

    const customer =
      existingMobile && !existingMobile.isActive
        ? existingMobile
        : await usersRepo.createCustomer({
            name,
            mobile,
            email,
            password,
            whatsappOptIn,
          });

    const code = String(randomInt(100000, 999999));
    await usersRepo.createOtp(mobile, code, "signup");
    await mockOtpProvider.sendOtp(mobile, code, locale);

    return NextResponse.json(
      {
        customerId: customer.customerId,
        mobile,
        otpRequired: true,
        devMockOtp: code, // Local MVP dev display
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
