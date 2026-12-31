import { NextRequest, NextResponse } from "next/server";
import {
  clearPasswordResetCookie,
  setPasswordResetCookie,
} from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier ?? "").trim();
    const code = String(body.code ?? "").trim();
    const isMobile = /^[6-9][0-9]{9}$/.test(identifier);
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    if ((!isMobile && !isEmail) || !/^[0-9]{6}$/.test(code)) {
      const response = NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Enter a valid contact and 6-digit OTP.",
          },
        },
        { status: 400 }
      );
      clearPasswordResetCookie(response);
      return response;
    }

    const channel = isMobile ? "mobile" : "email";
    const target = channel === "email" ? identifier.toLowerCase() : identifier;
    const result = await usersRepo.verifyPasswordResetOtp(
      target,
      code,
      channel
    );
    if (!result.ok) {
      const response = NextResponse.json(
        {
          error: {
            code: "OTP_INVALID",
            message: "Invalid or expired OTP. Request a new code and try again.",
          },
        },
        { status: 400 }
      );
      clearPasswordResetCookie(response);
      return response;
    }

    const response = NextResponse.json({ verified: true });
    setPasswordResetCookie(response, result.resetToken);
    return response;
  } catch {
    const response = NextResponse.json(
      { error: { code: "INTERNAL", message: "OTP verification failed." } },
      { status: 500 }
    );
    clearPasswordResetCookie(response);
    return response;
  }
}
