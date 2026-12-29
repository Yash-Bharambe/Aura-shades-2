import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireAdmin } from "@/lib/admin-auth";
import {
  detectHeaderRowIndex,
  suggestColumnMapping,
} from "@/lib/admin/bulk-import";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Upload an .xlsx or .csv file." } },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buf, { type: "buffer" });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Spreadsheet has no sheets." } },
        { status: 400 }
      );
    }

    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: true,
    });

    const rows: string[][] = rawRows.map((r) =>
      Array.isArray(r) ? r.map((cell) => String(cell ?? "")) : []
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "File is empty." } },
        { status: 400 }
      );
    }

    const headerRowIndex = detectHeaderRowIndex(rows);
    const headers = rows[headerRowIndex] ?? [];
    const dataRows = rows.slice(headerRowIndex + 1);
    const suggestedMapping = suggestColumnMapping(headers);
    const hasLeadingBlankColumn = headers.length > 0 && headers[0].trim() === "";

    return NextResponse.json({
      fileName: file.name,
      sheetName: firstSheetName,
      headerRowIndex,
      hasLeadingBlankColumn,
      headers,
      suggestedMapping,
      totalDataRows: dataRows.length,
      dataRows,
    });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Could not parse Excel/CSV file." } },
      { status: 400 }
    );
  }
}
