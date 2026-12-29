import { NextRequest, NextResponse } from "next/server";
import {
  createAdminToken,
  setAdminCookie,
  verifyAdminCredentials,
} from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email ?? "");
    const password = String(body.password ?? "");

    if (!verifyAdminCredentials(email, password)) {
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid admin email or password." } },
        { status: 401 }
      );
    }

    const token = createAdminToken();
    const res = NextResponse.json({ ok: true, email });
    setAdminCookie(res, token);
    return res;
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid login payload." } },
      { status: 400 }
    );
  }
}
