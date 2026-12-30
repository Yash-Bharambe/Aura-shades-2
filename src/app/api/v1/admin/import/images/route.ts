import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { requireAdmin } from "@/lib/admin-auth";

const ZIP_LIMIT = 25 * 1024 * 1024;
const FILE_LIMIT = 100;
const IMAGE_LIMIT = 5 * 1024 * 1024;
const TYPES = { jpeg: ".jpg", png: ".png", webp: ".webp" } as const;
function imageExt(bytes: Buffer) {
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return ".jpg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return ".png";
  if (bytes.length >= 12 && bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP") return ".webp";
  return null;
}
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(); if (denied) return denied;
  try {
    const form = await req.formData();
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    const uploaded: Array<{ name:string; sku:string; url:string; blobPath:string }> = [];
    const failed: Array<{ name:string; message:string }> = [];
    const queue: Array<{ name:string; bytes:Buffer }> = [];
    for (const file of files) {
      const ext = path.extname(file.name).toLowerCase();
      if (ext === ".zip") {
        if (file.size > ZIP_LIMIT) { failed.push({name:file.name,message:"ZIP must be 25 MB or smaller."}); continue; }
        const zip = await JSZip.loadAsync(Buffer.from(await file.arrayBuffer()), { checkCRC32:true });
        const entries = Object.values(zip.files).filter((entry) => !entry.dir);
        if (entries.length > FILE_LIMIT) { failed.push({name:file.name,message:`ZIP has more than ${FILE_LIMIT} files.`}); continue; }
        for (const entry of entries) {
          const normalized = entry.name.replace(/\\/g,"/");
          if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized) || normalized.split("/").some((part)=>part==="..")) { failed.push({name:entry.name,message:"Unsafe ZIP path rejected."}); continue; }
          const entryExt = path.extname(normalized).toLowerCase();
          if (![".jpg",".jpeg",".png",".webp"].includes(entryExt)) continue;
          const bytes = Buffer.from(await entry.async("nodebuffer"));
          queue.push({name:normalized,bytes});
        }
      } else queue.push({name:file.name,bytes:Buffer.from(await file.arrayBuffer())});
    }
    for (const item of queue) {
      if (item.bytes.length > IMAGE_LIMIT) { failed.push({name:item.name,message:"Image must be 5 MB or smaller."}); continue; }
      const ext = imageExt(item.bytes); if (!ext) { failed.push({name:item.name,message:"Only real JPEG, PNG and WebP images are accepted."}); continue; }
      const base = path.basename(item.name, path.extname(item.name));
      const sku = base.replace(/_(?:[1-5])$/i, "").trim().toUpperCase();
      if (!sku) { failed.push({name:item.name,message:"Could not read a SKU from the filename."}); continue; }
      const blobPath = path.posix.join("products",`${Date.now()}-${randomUUID().slice(0,8)}${ext}`);
      const target = path.join(process.cwd(),"public","uploads",...blobPath.split("/"));
      await fs.mkdir(path.dirname(target),{recursive:true}); await fs.writeFile(target,item.bytes,{flag:"wx"});
      uploaded.push({name:item.name,sku,url:`/uploads/${blobPath}`,blobPath});
    }
    return NextResponse.json({uploaded,failed});
  } catch { return NextResponse.json({error:{code:"UPLOAD_FAILED",message:"Could not process image files."}},{status:400}); }
}
