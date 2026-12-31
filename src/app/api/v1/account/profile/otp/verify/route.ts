import { NextRequest, NextResponse } from "next/server";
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

  try {
    const body = await req.json();
    if (body.channel !== "email" && body.channel !== "mobile") {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Choose an email or mobile verification channel." } },
        { status: 400 }
      );
    }

    const channel: "email" | "mobile" = body.channel;
    const target = String(body.value ?? "").trim();
    const code = String(body.code ?? "").trim();
    const normalizedTarget = channel === "email" ? target.toLowerCase() : target;
    const currentTarget =
      channel === "email" ? customer.email.toLowerCase() : customer.mobile;
    const validTarget =
      channel === "email"
        ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedTarget)
        : /^[6-9][0-9]{9}$/.test(normalizedTarget);

    if (!validTarget || !/^\d{6}$/.test(code) || normalizedTarget === currentTarget) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid contact value and 6-digit OTP." } },
        { status: 400 }
      );
    }

    const verified = await usersRepo.verifyProfileOtp(normalizedTarget, code, channel);
    if (!verified) {
      return NextResponse.json(
        { error: { code: "OTP_INVALID", message: "The OTP is incorrect or has expired. Request a new one and try again." } },
        { status: 400 }
      );
    }

    return NextResponse.json({ verified: true });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not verify the code." } },
      { status: 500 }
    );
  }
}
