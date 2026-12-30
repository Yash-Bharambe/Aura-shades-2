import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import path from "node:path";
import { requireAdmin } from "@/lib/admin-auth";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (SRS NFR-SEC-09)

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "No image file provided." } },
        { status: 400 }
      );
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Only JPEG, PNG, and WebP images are allowed.",
          },
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Image must be 5 MB or smaller." } },
        { status: 400 }
      );
    }

    const blobPath = path.posix.join(
      "products",
      `${Date.now()}-${randomUUID().slice(0, 8)}${ext}`
    );
    const uploadPath = path.join(process.cwd(), "public", "uploads", ...blobPath.split("/"));
    await fs.mkdir(path.dirname(uploadPath), { recursive: true });
    const bytes = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(uploadPath, bytes, { flag: "wx" });

    return NextResponse.json(
      { url: `/uploads/${blobPath}`, blobPath },
      { status: 201 }
    );
  } catch (err) {
    console.error("Local product image upload failed:", err);
    return NextResponse.json(
      {
        error: {
          code: "UPLOAD_FAILED",
          message: "Could not save image locally. Please try again.",
        },
      },
      { status: 500 }
    );
  }
}
