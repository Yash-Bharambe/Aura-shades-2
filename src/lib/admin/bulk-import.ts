import type { Product } from "@/lib/types";

export const CANONICAL_IMPORT_FIELDS = [
  "title",
  "code",
  "brand",
  "modelNo",
  "frame",
  "shape",
  "size",
  "material",
  "lensStyle",
  "color",
  "lensColor",
  "rimType",
  "gender",
  "mrp",
  "discountPrice",
] as const;

export type ImportFieldKey = (typeof CANONICAL_IMPORT_FIELDS)[number];
export type ColumnMapping = Record<ImportFieldKey, number>; // -1 = unmapped

export const IMPORT_FIELD_LABELS: Record<ImportFieldKey, string> = {
  title: "Title *",
  code: "Code (SKU) *",
  brand: "Brand Title",
  modelNo: "Model No",
  frame: "Frame",
  shape: "Shape",
  size: "Size",
  material: "Material",
  lensStyle: "LensStyle",
  color: "Color (Frame)",
  lensColor: "LensColor",
  rimType: "RimType",
  gender: "Gender",
  mrp: "MRP *",
  discountPrice: "Discount Price",
};

const HEADER_ALIASES: Record<ImportFieldKey, string[]> = {
  title: ["title", "product name", "name", "product title"],
  code: ["code", "sku", "item code", "product code"],
  brand: ["brand title", "brand"],
  modelNo: ["model no", "model", "model num", "model number"],
  frame: ["frame", "frame type"],
  shape: ["shape", "frame shape"],
  size: ["size"],
  material: ["material", "frame material"],
  lensStyle: ["lensstyle", "lens style", "lens"],
  color: ["color", "colour", "frame color", "frame colour"],
  lensColor: ["lenscolor", "lens color", "lens colour"],
  rimType: ["rimtype", "rim type", "rim"],
  gender: ["gender", "for"],
  mrp: ["mrp", "list price", "max retail price"],
  discountPrice: ["discount price", "selling price", "sale price", "price", "offer price"],
};

export function detectHeaderRowIndex(rows: string[][]): number {
  const maxScan = Math.min(rows.length, 6);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i++) {
    const normalized = rows[i].map((cell) => cell.trim().toLowerCase());
    let score = 0;
    for (const key of CANONICAL_IMPORT_FIELDS) {
      if (normalized.some((h) => HEADER_ALIASES[key].includes(h))) {
        score++;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function suggestColumnMapping(headers: string[]): ColumnMapping {
  const mapping = {} as ColumnMapping;
  const normalized = headers.map((h) => h.trim().toLowerCase().replace(/\s+/g, " "));

  for (const field of CANONICAL_IMPORT_FIELDS) {
    const aliases = HEADER_ALIASES[field];
    const idx = normalized.findIndex((h) => h !== "" && aliases.includes(h));
    mapping[field] = idx;
  }
  return mapping;
}

function normalizeFrameType(
  rawShape: string,
  rawFrame: string,
  warnings: string[]
): Product["frameType"] {
  const combined = `${rawShape} ${rawFrame}`.trim().toLowerCase();
  if (!combined) return "wayfarer";

  if (/wayf[ea]r[ea]r|wayfar/.test(combined)) {
    if (/wayferer/i.test(combined)) {
      warnings.push("Typo normalized: Wayferer → Wayfarer");
    }
    return "wayfarer";
  }
  if (/avai?tor|aviat|pilot/.test(combined)) {
    if (/avaitor/i.test(combined)) {
      warnings.push("Typo normalized: Avaitor → Aviator");
    }
    return "aviator";
  }
  if (/cat[\s-]?eye|cateye/.test(combined)) return "cat_eye";
  if (/round|circle|oval/.test(combined)) return "round";
  if (/sport|wrap|shield/.test(combined)) return "sport";
  if (/square|rect/.test(combined)) return "square";

  return "wayfarer";
}

function normalizeGender(raw: string): Product["gender"] {
  const g = raw.trim().toLowerCase();
  if (!g) return "unisex";
  if (g === "men" || g === "man" || g === "male" || g.startsWith("men")) return "men";
  if (g === "women" || g === "woman" || g === "female" || g.startsWith("women") || g.startsWith("girl")) {
    return "women";
  }
  return "unisex";
}

function normalizeSize(raw: string): Product["size"] {
  const s = raw.trim().toLowerCase();
  if (s.startsWith("s")) return "small";
  if (s.startsWith("l")) return "large";
  if (s.includes("free")) return "free";
  return "medium";
}

function parsePrice(raw: string): number {
  const cleaned = raw.replace(/[₹,\s]/g, "").trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function colorToHex(colorName: string, fallback: string): string {
  const c = colorName.toLowerCase();
  if (c.includes("gold")) return "#b45309";
  if (c.includes("silver") || c.includes("grey") || c.includes("gray")) return "#64748b";
  if (c.includes("blue") || c.includes("navy")) return "#0284c7";
  if (c.includes("green")) return "#15803d";
  if (c.includes("brown") || c.includes("tortoise") || c.includes("amber")) return "#78350f";
  if (c.includes("red") || c.includes("wine") || c.includes("maroon")) return "#9f1239";
  if (c.includes("pink") || c.includes("rose")) return "#e11d48";
  if (c.includes("black") || c.includes("smoke")) return "#111827";
  if (c.includes("orange") || c.includes("fire")) return "#ea580c";
  if (c.includes("yellow")) return "#ca8a04";
  return fallback;
}

export interface NormalizedImportRow {
  rowIndex: number;
  skipped: boolean;
  warnings: string[];
  errors: string[];
  product: Product | null;
}

export function normalizeImportRows(
  dataRows: string[][],
  mapping: ColumnMapping
): NormalizedImportRow[] {
  const get = (row: string[], key: ImportFieldKey): string => {
    const idx = mapping[key];
    if (idx === undefined || idx < 0 || idx >= row.length) return "";
    return String(row[idx] ?? "").trim();
  };

  return dataRows.map((row, i) => {
    // Skip blank rows
    const hasAnyValue = CANONICAL_IMPORT_FIELDS.some((k) => get(row, k) !== "");
    if (!hasAnyValue) {
      return {
        rowIndex: i + 1,
        skipped: true,
        warnings: [],
        errors: [],
        product: null,
      };
    }

    const warnings: string[] = [];
    const errors: string[] = [];

    const title = get(row, "title");
    const code = get(row, "code").toUpperCase();
    const brand = get(row, "brand") || "Aura Shades";
    const modelNo = get(row, "modelNo") || null;
    const frame = get(row, "frame");
    const shape = get(row, "shape");
    const size = normalizeSize(get(row, "size"));
    const material = get(row, "material") || "";
    const rawLensStyle = get(row, "lensStyle");
    const lensStyle = /pol[ao]r/i.test(rawLensStyle)
      ? rawLensStyle.replace(/polorized/i, "Polarized")
      : rawLensStyle || "";
    if (/polorized/i.test(rawLensStyle)) {
      warnings.push("Typo normalized: Polorized → Polarized");
    }
    const color = get(row, "color") || "Black";
    const lensColor = get(row, "lensColor") || "Smoke";
    const rimType = get(row, "rimType") || "";
    const rawGender = get(row, "gender");
    const gender = normalizeGender(rawGender);
    const mrp = parsePrice(get(row, "mrp"));
    const rawDiscount = parsePrice(get(row, "discountPrice"));

    if (!title) errors.push("Missing Title");
    if (!code) errors.push("Missing Code (SKU)");
    if (mrp <= 0) errors.push("Invalid or missing MRP");

    let price = rawDiscount;
    if (mrp > 0 && rawDiscount <= 0) {
      price = mrp;
      warnings.push("Discount Price blank/0 — defaulted to MRP");
    } else if (mrp > 0 && rawDiscount > mrp) {
      price = mrp;
      warnings.push("Discount Price exceeded MRP — capped to MRP");
    }

    if (!rawGender) warnings.push("Optional Gender missing — defaulted to unisex");
    if (!material) warnings.push("Optional Material missing — left blank");
    if (!rimType) warnings.push("Optional RimType missing — left blank");

    const frameType = normalizeFrameType(shape, frame, warnings);
    const polarized = /polar/i.test(lensStyle) || /polar/i.test(title);

    if (errors.length > 0) {
      return { rowIndex: i + 1, skipped: false, warnings, errors, product: null };
    }

    const slugBase = slugify(`${title}-${code}`) || slugify(code);
    const categorySlugs: string[] = [];
    if (frameType === "aviator") categorySlugs.push("aviators");
    if (frameType === "wayfarer" || frameType === "square") categorySlugs.push("wayfarers");
    if (frameType === "cat_eye" || frameType === "round" || gender === "women") {
      categorySlugs.push("retro-women");
    }
    if (polarized) categorySlugs.push("polarized");
    if (categorySlugs.length === 0) categorySlugs.push("wayfarers");

    const product: Product = {
      productId: `imp-${slugify(code)}`,
      slug: slugBase,
      status: "active",
      nameEn: title,
      nameHi: null,
      descriptionEn: `${brand} ${title} sunglasses${lensStyle ? ` with ${lensStyle} lenses` : ""}.`,
      descriptionHi: null,
      categorySlugs,
      gender,
      frameType,
      size,
      material,
      lensStyle,
      rimType,
      polarized,
      brand,
      hsnCode: "9004",
      gstRate: 18,
      price,
      mrp,
      isFeatured: false,
      ratingSummary: { reviewCount: 0, avgRating: 0 },
      createdAt: new Date().toISOString(),
      variants: [
        {
          productVariantId: `var-${slugify(code)}`,
          productId: `imp-${slugify(code)}`,
          sku: code,
          modelNum: modelNo,
          variantLabel: `${color} / ${lensColor}`,
          frameColorEn: color,
          frameColorHi: null,
          lensColorEn: lensColor,
          lensColorHi: null,
          frameHex: colorToHex(color, "#1f2937"),
          lensHex: colorToHex(lensColor, "#374151"),
          priceOverride: null,
          mrpOverride: null,
          imageUrl: null,
          isAvailable: true,
          availableStock: 20,
        },
      ],
    };

    return { rowIndex: i + 1, skipped: false, warnings, errors: [], product };
  });
}
