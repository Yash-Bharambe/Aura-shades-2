import { NextRequest, NextResponse } from "next/server";
import { getAdminActor, requireAdmin } from "@/lib/admin-auth";
import {
  getAdminSettings,
  SettingsValidationError,
  updateAdminSettings,
} from "@/lib/settings/settings-service";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json(await getAdminSettings(), {
    headers: { "Cache-Control": "no-store" },
  });
}

async function save(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }

  const settings =
    typeof body === "object" &&
    body !== null &&
    "settings" in body
      ? body.settings
      : body;
  try {
    return NextResponse.json(
      await updateAdminSettings(settings, getAdminActor()),
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: error.message,
            fieldErrors: error.fieldErrors,
          },
        },
        { status: 400 }
      );
    }
    throw error;
  }
}

export const PUT = save;
export const PATCH = save;
