import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { translateEnglishToHindi } from "@/lib/admin/server-translation";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: { text?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }
  if (
    !body ||
    typeof body.text !== "string" ||
    !body.text.trim() ||
    body.text.length > 20000
  ) {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Enter text up to 20,000 characters." } },
      { status: 400 }
    );
  }

  const translatedText = await translateEnglishToHindi(body.text);
  return NextResponse.json({ translatedText });
}
