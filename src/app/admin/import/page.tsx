"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import {
  CANONICAL_IMPORT_FIELDS,
  IMPORT_FIELD_LABELS,
  normalizeImportRows,
  type ColumnMapping,
  type ImportFieldKey,
} from "@/lib/admin/bulk-import";

interface ParsedPayload {
  fileName: string;
  sheetName: string;
  headerRowIndex: number;
  hasLeadingBlankColumn: boolean;
  headers: string[];
  suggestedMapping: ColumnMapping;
  totalDataRows: number;
  dataRows: string[][];
}

interface CommitSummary {
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  warningCount: number;
}

export default function AdminBulkImportPage() {
  const router = useRouter();
  const [parsed, setParsed] = useState<ParsedPayload | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CommitSummary | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setError(null);
    setSummary(null);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/admin/import/parse", {
        method: "POST",
        body: fd,
      });
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not parse file.");
        return;
      }
      setParsed(data);
      setMapping(data.suggestedMapping);
    } finally {
      setParsing(false);
    }
  };

  const previewRows = useMemo(() => {
    if (!parsed || !mapping) return [];
    return normalizeImportRows(parsed.dataRows, mapping);
  }, [parsed, mapping]);

  const stats = useMemo(() => {
    const valid = previewRows.filter((r) => !r.skipped && r.errors.length === 0).length;
    const skipped = previewRows.filter((r) => r.skipped).length;
    const errors = previewRows.filter((r) => !r.skipped && r.errors.length > 0).length;
    const warnings = previewRows.reduce((s, r) => s + r.warnings.length, 0);
    return { valid, skipped, errors, warnings };
  }, [previewRows]);

  const updateMap = (field: ImportFieldKey, colIndex: number) => {
    if (!mapping) return;
    setMapping({ ...mapping, [field]: colIndex });
  };

  const handleCommit = async () => {
    if (!parsed || !mapping) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataRows: parsed.dataRows, mapping }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Import failed.");
        return;
      }
      setSummary(data);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Bulk Product Import (.xlsx / .csv)
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload supplier spreadsheets (matching <code>Sample Sunglasses Excel (1).csv</code>), review column mapping &amp; warnings, then upsert products by SKU (<code>Code</code>).
        </p>
      </div>

      {/* Step 1: Upload */}
      <label className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 bg-white p-8 text-center transition hover:border-slate-900">
        <FileSpreadsheet className="h-10 w-10 text-emerald-600" />
        <span className="mt-3 text-sm font-bold text-slate-900">
          {parsing ? "Reading spreadsheet..." : "Click to upload .xlsx or .csv file"}
        </span>
        <span className="mt-1 text-xs text-slate-500">
          Auto-detects blank leading columns, skips blank rows, normalizes typos (e.g. Wayferer → Wayfarer), and defaults blank/0 Discount Price to MRP.
        </span>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileUpload}
          className="hidden"
        />
      </label>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {summary && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>Import Complete!</span>
          </div>
          <p className="mt-1">
            Created: <strong>{summary.created}</strong> • Updated (by SKU):{" "}
            <strong>{summary.updated}</strong> • Skipped blank rows:{" "}
            <strong>{summary.skipped}</strong> • Errors:{" "}
            <strong>{summary.errors}</strong> • Warnings handled:{" "}
            <strong>{summary.warningCount}</strong>
          </p>
          <div className="mt-3 flex gap-3">
            <Link
              href="/admin/products"
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              View Products
            </Link>
            <Link
              href="/en/products"
              target="_blank"
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800"
            >
              Preview Storefront →
            </Link>
          </div>
        </div>
      )}

      {parsed && mapping && (
        <>
          {parsed.hasLeadingBlankColumn && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Detected a blank leading column (shifted header). Column mapping was auto-adjusted — verify below before importing.
              </span>
            </div>
          )}

          {/* Step 2: Column Mapping */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">
              Column Mapping ({parsed.fileName} — {parsed.sheetName})
            </h2>
            <p className="text-xs text-slate-500">
              Header detected at row #{parsed.headerRowIndex + 1}. Adjust any dropdown if a column looks shifted.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {CANONICAL_IMPORT_FIELDS.map((field) => (
                <label key={field} className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700">
                    {IMPORT_FIELD_LABELS[field]}
                  </span>
                  <select
                    value={mapping[field]}
                    onChange={(e) => updateMap(field, Number(e.target.value))}
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value={-1}>— Not mapped —</option>
                    {parsed.headers.map((h, idx) => (
                      <option key={idx} value={idx}>
                        Col {idx + 1}: {h.trim() || "(blank)"}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>

          {/* Step 3: Preview Stats & Commit */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap gap-3 text-xs font-semibold">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">
                Ready: {stats.valid}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                Blank skipped: {stats.skipped}
              </span>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">
                Warnings: {stats.warnings}
              </span>
              <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-700">
                Errors: {stats.errors}
              </span>
            </div>

            <button
              type="button"
              disabled={committing || stats.valid === 0}
              onClick={handleCommit}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Upload className="h-4 w-4" />
              <span>
                {committing
                  ? "Importing..."
                  : `Import ${stats.valid} Product(s)`}
              </span>
            </button>
          </div>

          {/* Preview Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2.5">Row</th>
                  <th className="p-2.5">Title</th>
                  <th className="p-2.5">SKU</th>
                  <th className="p-2.5">Shape</th>
                  <th className="p-2.5">Gender</th>
                  <th className="p-2.5">MRP / Price</th>
                  <th className="p-2.5">Warnings / Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewRows.slice(0, 50).map((r) => (
                  <tr
                    key={r.rowIndex}
                    className={
                      r.skipped
                        ? "bg-slate-50 text-slate-400"
                        : r.errors.length > 0
                        ? "bg-rose-50"
                        : ""
                    }
                  >
                    <td className="p-2.5 font-mono">{r.rowIndex}</td>
                    {r.skipped ? (
                      <td colSpan={6} className="p-2.5 italic">
                        Blank row — skipped
                      </td>
                    ) : (
                      <>
                        <td className="p-2.5 font-semibold">
                          {r.product?.nameEn ?? "—"}
                        </td>
                        <td className="p-2.5 font-mono">
                          {r.product?.variants[0]?.sku ?? "—"}
                        </td>
                        <td className="p-2.5 capitalize">
                          {r.product?.frameType ?? "—"}
                        </td>
                        <td className="p-2.5 capitalize">
                          {r.product?.gender ?? "—"}
                        </td>
                        <td className="p-2.5">
                          {r.product ? `₹${r.product.mrp} / ₹${r.product.price}` : "—"}
                        </td>
                        <td className="p-2.5">
                          {r.errors.length > 0 && (
                            <span className="font-semibold text-rose-700">
                              Error: {r.errors.join("; ")}
                            </span>
                          )}
                          {r.warnings.length > 0 && (
                            <span className="text-amber-800">
                              {r.errors.length > 0 ? " | " : ""}
                              {r.warnings.join("; ")}
                            </span>
                          )}
                          {r.errors.length === 0 && r.warnings.length === 0 && (
                            <span className="text-emerald-700">OK</span>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
