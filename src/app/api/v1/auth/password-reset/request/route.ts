import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { mockOtpProvider } from "@/lib/adapters/mock";
import { clearPasswordResetCookie } from "@/lib/auth";
import { hashToken, usersRepo } from "@/lib/repos/users";

const genericResponse = () =>
  NextResponse.json({ requested: true });

export async function POST(req: NextRequest) {
  if (String(process.env.NODE_ENV) === "production") {
    const response = NextResponse.json(
      {
        error: {
          code: "OTP_PROVIDER_UNAVAILABLE",
          message: "OTP delivery is not configured.",
        },
      },
      { status: 503 }
    );
    clearPasswordResetCookie(response);
    return response;
  }

  try {
    const body = await req.json();
    const identifier = String(body.identifier ?? "").trim();
    const isMobile = /^[6-9][0-9]{9}$/.test(identifier);
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    if (!isMobile && !isEmail) {
      const response = NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Enter a valid 10-digit mobile number or email address.",
          },
        },
        { status: 400 }
      );
      clearPasswordResetCookie(response);
      return response;
    }

    const channel = isMobile ? "mobile" : "email";
    const target = channel === "email" ? identifier.toLowerCase() : identifier;
    const clientIp =
      req.headers.get("x-real-ip")?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const code = String(randomInt(100000, 1000000));
    const issue = await usersRepo.requestPasswordResetOtp(
      target,
      code,
      channel,
      hashToken(clientIp)
    );
    if (issue.shouldSend) {
      await mockOtpProvider.sendOtp(
        target,
        code,
        body.locale === "hi" ? "hi" : "en",
        channel
      );
    }

    const response = genericResponse();
    clearPasswordResetCookie(response);
    return response;
  } catch {
    const response = NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not request a password reset." } },
      { status: 500 }
    );
    clearPasswordResetCookie(response);
    return response;
  }
}
