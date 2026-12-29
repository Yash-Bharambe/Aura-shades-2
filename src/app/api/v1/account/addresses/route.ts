import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { usersRepo } from "@/lib/repos/users";

export async function GET() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  const addresses = await usersRepo.listAddresses(customer.customerId);
  return NextResponse.json({ addresses });
}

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
    const recipient = String(body.recipient ?? "").trim();
    const mobile = String(body.mobile ?? "").trim();
    const line1 = String(body.line1 ?? "").trim();
    const city = String(body.city ?? "").trim();
    const state = String(body.state ?? "").trim();
    const pincode = String(body.pincode ?? "").trim();

    if (!recipient || !/^[6-9][0-9]{9}$/.test(mobile) || !line1 || !city || !state || !/^[1-9][0-9]{5}$/.test(pincode)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Please fill all required address fields correctly." } },
        { status: 400 }
      );
    }

    const address = await usersRepo.saveAddress(customer.customerId, {
      label: String(body.label ?? "Home").trim() || "Home",
      recipient,
      mobile,
      line1,
      line2: body.line2 ? String(body.line2).trim() : undefined,
      landmark: body.landmark ? String(body.landmark).trim() : undefined,
      city,
      state,
      pincode,
      isDefault: Boolean(body.isDefault),
    });

    return NextResponse.json({ address }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not save address." } },
      { status: 500 }
    );
  }
}
