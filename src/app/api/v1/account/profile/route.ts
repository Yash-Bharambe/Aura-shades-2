import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer, toPublicCustomer } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function PATCH(req: NextRequest) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const mobile = String(body.mobile ?? "").trim();

    if (name.length < 2) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Full name is required." } },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid email address." } },
        { status: 400 }
      );
    }
    if (!/^[6-9][0-9]{9}$/.test(mobile)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Enter a valid 10-digit Indian mobile number." } },
        { status: 400 }
      );
    }

    const result = await usersRepo.updateCustomerProfile(customer.customerId, {
      name,
      email,
      mobile,
      emailCode: String(body.emailCode ?? ""),
      mobileCode: String(body.mobileCode ?? ""),
    });
    if (!result.ok) {
      const status = result.code === "NOT_FOUND"
        ? 404
        : result.code === "EMAIL_TAKEN" || result.code === "MOBILE_TAKEN"
          ? 409
          : 400;
      const message =
        result.code === "OTP_INVALID"
          ? "A valid, unexpired OTP is required for each changed contact detail."
          : result.code === "EMAIL_TAKEN"
            ? "That email address is already in use."
            : result.code === "MOBILE_TAKEN"
              ? "That mobile number is already in use."
              : "Account not found.";
      return NextResponse.json(
        { error: { code: result.code, message } },
        { status }
      );
    }

    return NextResponse.json({ customer: toPublicCustomer(result.customer) });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not update profile." } },
      { status: 500 }
    );
  }
}
