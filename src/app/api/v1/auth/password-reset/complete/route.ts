import { NextRequest, NextResponse } from "next/server";
import {
  clearPasswordResetCookie,
  PASSWORD_RESET_COOKIE_NAME,
} from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) {
    const response = NextResponse.json(
      { error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } },
      { status: 403 }
    );
    clearPasswordResetCookie(response);
    return response;
  }

  try {
    const body = await req.json();
    const password = String(body.password ?? "");
    const confirmPassword = String(body.confirmPassword ?? "");
    if (password.length < 8) {
      const response = NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Password must be at least 8 characters.",
          },
        },
        { status: 400 }
      );
      return response;
    }
    if (password !== confirmPassword) {
      const response = NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Passwords do not match.",
          },
        },
        { status: 400 }
      );
      return response;
    }

    const resetToken = req.cookies.get(PASSWORD_RESET_COOKIE_NAME)?.value ?? "";
    const reset = await usersRepo.completePasswordReset(resetToken, password);
    if (!reset) {
      const response = NextResponse.json(
        {
          error: {
            code: "RESET_CHALLENGE_INVALID",
            message: "Your reset verification expired. Request and verify a new OTP.",
          },
        },
        { status: 401 }
      );
      clearPasswordResetCookie(response);
      return response;
    }

    const response = NextResponse.json({ reset: true });
    clearPasswordResetCookie(response);
    return response;
  } catch {
    const response = NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not reset the password." } },
      { status: 500 }
    );
    clearPasswordResetCookie(response);
    return response;
  }
}
