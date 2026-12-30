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

function detectedType(bytes: Buffer): keyof typeof ALLOWED_TYPES | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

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

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Image must be 5 MB or smaller." } },
        { status: 400 }
      );
    }

    const blobPath = path.posix.join(
      "products",
      `${Date.now()}-${randomUUID().slice(0, 8)}`
    );
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = detectedType(bytes);
    if (!type) return NextResponse.json({ error: { code: "VALIDATION_FAILED", message: "Only real JPEG, PNG, and WebP images are allowed." } }, { status: 400 });
    const finalBlobPath = `${blobPath}${ALLOWED_TYPES[type]}`;
    const uploadPath = path.join(process.cwd(), "public", "uploads", ...finalBlobPath.split("/"));
    await fs.mkdir(path.dirname(uploadPath), { recursive: true });
    await fs.writeFile(uploadPath, bytes, { flag: "wx" });

    return NextResponse.json(
      { url: `/uploads/${finalBlobPath}`, blobPath: finalBlobPath },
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
