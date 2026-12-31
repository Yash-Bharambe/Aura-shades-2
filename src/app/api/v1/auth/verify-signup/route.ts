import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie, toPublicCustomer } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.action === "complete") {
      const input = {
        name: String(body.name ?? "").trim(),
        mobile: String(body.mobile ?? "").trim(),
        email: String(body.email ?? "").trim().toLowerCase(),
        password: String(body.password ?? ""),
        whatsappOptIn: Boolean(body.whatsappOptIn),
      };
      if (input.name.length < 2) {
        return NextResponse.json(
          { error: { code: "VALIDATION_FAILED", message: "Full name is required." } },
          { status: 400 }
        );
      }
      if (!/^[6-9][0-9]{9}$/.test(input.mobile)) {
        return NextResponse.json(
          { error: { code: "VALIDATION_FAILED", message: "Enter a valid 10-digit Indian mobile number." } },
          { status: 400 }
        );
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
        return NextResponse.json(
          { error: { code: "VALIDATION_FAILED", message: "Enter a valid email address." } },
          { status: 400 }
        );
      }
      if (input.password.length < 8) {
        return NextResponse.json(
          { error: { code: "VALIDATION_FAILED", message: "Password must be at least 8 characters." } },
          { status: 400 }
        );
      }

      const result = await usersRepo.completeSignup(input);
      if (!result.ok) {
        return NextResponse.json(
          {
            error: {
              code: result.code,
              message:
                result.code === "OTP_NOT_VERIFIED"
                  ? "Verify both your mobile number and email before creating your account."
                  : result.code === "ALREADY_EXISTS"
                    ? "An account with this email or mobile already exists."
                    : "A pending signup already exists for these details. Continue its verification or use different details.",
            },
          },
          { status: result.code === "OTP_NOT_VERIFIED" ? 400 : 409 }
        );
      }

      const token = await usersRepo.createSession(result.customer.customerId);
      const res = NextResponse.json({
        customer: toPublicCustomer(result.customer),
      });
      setSessionCookie(res, token);
      return res;
    }

    if (body.channel !== "email" && body.channel !== "mobile") {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Choose a verification channel." } },
        { status: 400 }
      );
    }
    const channel = body.channel;
    const target = String(
      channel === "email" ? body.email ?? "" : body.mobile ?? ""
    ).trim();
    const code = String(body.code ?? "").trim();

    const result = await usersRepo.verifySignupOtp(target, code, channel);
    if (!result.ok) {
      return NextResponse.json(
        {
          error: {
            code: result.code,
            message: "Invalid or expired OTP code.",
          },
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ verified: true });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "OTP verification failed." } },
      { status: 500 }
    );
  }
}
