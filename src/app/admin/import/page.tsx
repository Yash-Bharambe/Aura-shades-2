"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronDown, FileSpreadsheet, FileUp, RotateCcw, Search, UploadCloud, X } from "lucide-react";
import { CANONICAL_IMPORT_FIELDS, IMPORT_FIELD_LABELS, normalizeImportRows, type ColumnMapping, type ImportFieldKey } from "@/lib/admin/bulk-import";

interface ParsedPayload { fileName: string; sheetName: string; headerRowIndex: number; hasLeadingBlankColumn: boolean; headers: string[]; suggestedMapping: ColumnMapping; totalDataRows: number; dataRows: string[][]; }
interface CommitSummary { created: number; updated: number; skipped: number; errors: number; warningCount: number; details?: Array<{ row: number; errors: string[] }>; }
interface UploadedImage { name: string; sku: string; url: string; blobPath: string; }
type RowFilter = "all" | "ready" | "issues" | "skipped";
const REQUIRED_FIELDS: ImportFieldKey[] = ["title", "code", "mrp"];
const money = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export default function AdminBulkImportPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedPayload | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<CommitSummary | null>(null);
  const [search, setSearch] = useState("");
  const [rowFilter, setRowFilter] = useState<RowFilter>("all");
  const [images, setImages] = useState<Record<string, UploadedImage[]>>({});
  const [unmatched, setUnmatched] = useState<UploadedImage[]>([]);
  const [uploadFailures, setUploadFailures] = useState<Array<{ name: string; message: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [targetSku, setTargetSku] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const uploadImages = async (files: FileList | File[], forcedSku: string | null = targetSku) => {
    setUploading(true);
    const fd = new FormData(); Array.from(files).forEach((file) => fd.append("files", file));
    try {
      const response = await fetch("/api/v1/admin/import/images", { method: "POST", body: fd });
      const body = await response.json(); if (!response.ok) throw new Error(body?.error?.message ?? "Image upload failed.");
      setUploadFailures((old) => [...old, ...(body.failed ?? [])]);
      const bySku = new Map(previewRows.filter((row) => row.product).map((row) => [row.product!.variants[0].sku.toUpperCase(), row.product!.variants[0].sku.toUpperCase()]));
      const next = { ...images }; const loose: UploadedImage[] = [];
      for (const item of (body.uploaded ?? []) as UploadedImage[]) {
        const key = forcedSku ?? bySku.get(item.sku.toUpperCase());
        if (!key) { loose.push(item); continue; }
        const list = next[key] ?? []; if (!list.some((image) => image.url === item.url)) next[key] = [...list, item].slice(0, 5);
      }
      setImages(next); setUnmatched((old) => [...old, ...loose]);
    } catch (e) { setUploadFailures((old) => [...old, { name: "Upload", message: e instanceof Error ? e.message : "Upload failed." }]); }
    finally { setUploading(false); setTargetSku(null); if (imageInputRef.current) imageInputRef.current.value = ""; }
  };
  const assignImage = (image: UploadedImage, sku: string) => { setImages((old) => { const existing = old[sku] ?? []; return { ...old, [sku]: existing.some((item) => item.url === image.url) ? existing : [...existing, image].slice(0, 5) }; }); setUnmatched((old) => old.filter((item) => item.url !== image.url)); };
  const openImagePicker = (sku: string | null = null) => { setTargetSku(sku); imageInputRef.current?.click(); };

  const handleFileUpload = async (file?: File) => {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(extension ?? "")) { setError("Choose an Excel (.xlsx, .xls) or CSV file."); return; }
    setParsing(true); setError(""); setSummary(null); setParsed(null); setMapping(null);
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch("/api/v1/admin/import/parse", { method: "POST", body: fd });
      if (res.status === 401) { router.push("/admin/login"); return; }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not read this spreadsheet.");
      setParsed(data); setMapping(data.suggestedMapping); setRowFilter("all"); setSearch("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not read this spreadsheet."); }
    finally { setParsing(false); if (inputRef.current) inputRef.current.value = ""; }
  };

  const previewRows = useMemo(() => parsed && mapping ? normalizeImportRows(parsed.dataRows, mapping) : [], [parsed, mapping]);
  const stats = useMemo(() => ({ ready: previewRows.filter((r) => !r.skipped && r.errors.length === 0).length, skipped: previewRows.filter((r) => r.skipped).length, errors: previewRows.filter((r) => !r.skipped && r.errors.length > 0).length, warnings: previewRows.reduce((sum, row) => sum + row.warnings.length, 0) }), [previewRows]);
  const mappedRequired = mapping ? REQUIRED_FIELDS.every((field) => mapping[field] >= 0) : false;
  const visibleRows = useMemo(() => previewRows.filter((row) => {
    if (rowFilter === "ready" && (row.skipped || row.errors.length)) return false;
    if (rowFilter === "issues" && (row.skipped || (!row.errors.length && !row.warnings.length))) return false;
    if (rowFilter === "skipped" && !row.skipped) return false;
    if (search.trim() && ![row.product?.nameEn ?? "", row.product?.variants[0]?.sku ?? "", ...row.errors, ...row.warnings].join(" ").toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  }), [previewRows, rowFilter, search]);

  const updateMap = (field: ImportFieldKey, value: number) => { if (mapping) setMapping({ ...mapping, [field]: value }); };
  const resetImport = () => { setParsed(null); setMapping(null); setSummary(null); setError(""); setSearch(""); setRowFilter("all"); };
  const handleCommit = async () => {
    if (!parsed || !mapping || !stats.ready || !mappedRequired) return;
    setCommitting(true); setError("");
    try {
      const res = await fetch("/api/v1/admin/import/commit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataRows: parsed.dataRows, mapping, imagesBySku: images }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Import failed.");
      setSummary(data); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setError(e instanceof Error ? e.message : "Import failed. Please try again."); }
    finally { setCommitting(false); }
  };

  return <div className="mx-auto max-w-6xl space-y-6 pb-12">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-amber-800">Product catalogue</p><h1 className="text-3xl font-bold tracking-tight text-slate-950">Bulk import</h1><p className="mt-1 max-w-2xl text-sm text-slate-600">Bring supplier spreadsheets into your catalogue. Check the columns and preview every row before saving.</p></div>{parsed && <button onClick={resetImport} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><RotateCcw className="h-4 w-4" /> Start over</button>}</header>

    <nav aria-label="Import progress" className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">{[{ n: "01", title: "Choose file", done: !!parsed }, { n: "02", title: "Match columns", done: !!parsed && !!mapping && mappedRequired }, { n: "03", title: "Review & import", done: !!summary }].map((step, index) => <div key={step.n} className={`flex min-w-0 items-center gap-2 rounded-xl px-2 py-2 sm:gap-3 sm:px-3 ${step.done ? "bg-emerald-50" : "bg-slate-50"}`}><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${step.done ? "bg-emerald-700 text-white" : "bg-white text-slate-500 ring-1 ring-slate-200"}`}>{step.done ? <Check className="h-4 w-4" /> : step.n}</span><span className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Step {index + 1}</span><span className="block truncate text-xs font-bold text-slate-800 sm:text-sm">{step.title}</span></span>{index < 2 && <ArrowRight className="ml-auto hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />}</div>)}</nav>

    {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

    {summary && <section role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-700 text-white"><CheckCircle2 className="h-5 w-5" /></span><div><h2 className="text-lg font-bold text-emerald-950">Import finished</h2><p className="mt-0.5 text-sm text-emerald-800">Your catalogue has been updated from {parsed?.fileName}.</p></div></div><button onClick={resetImport} className="min-h-10 rounded-lg border border-emerald-300 bg-white px-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-100">Import another file</button></div><div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{[{ label: "Created", value: summary.created }, { label: "Updated by SKU", value: summary.updated }, { label: "Blank rows skipped", value: summary.skipped }, { label: "Rows with errors", value: summary.errors }].map((item) => <div key={item.label} className="rounded-xl border border-emerald-200/70 bg-white/70 p-3"><p className="text-xl font-bold tabular-nums text-slate-950">{item.value}</p><p className="text-xs text-slate-600">{item.label}</p></div>)}</div>{summary.details?.length ? <details className="mt-4 rounded-xl border border-rose-200 bg-white p-3"><summary className="cursor-pointer text-sm font-bold text-rose-800">View {summary.details.length} row error(s)</summary><ul className="mt-2 space-y-1 text-xs text-rose-800">{summary.details.map((item) => <li key={item.row}>Row {item.row}: {item.errors.join("; ")}</li>)}</ul></details> : null}<div className="mt-4 flex flex-wrap gap-2"><Link href="/admin/products" className="inline-flex min-h-10 items-center rounded-lg bg-emerald-800 px-4 text-sm font-bold text-white hover:bg-emerald-700">View products</Link><Link href="/en/products" target="_blank" className="inline-flex min-h-10 items-center rounded-lg border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-100">Preview storefront <ArrowRight className="ml-2 h-4 w-4" /></Link></div></section>}

    {!parsed && !summary && <section className="grid gap-4 lg:grid-cols-[1.45fr_0.8fr]"><div><button type="button" onClick={() => inputRef.current?.click()} disabled={parsing} className="group flex min-h-64 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-center transition hover:border-amber-700 hover:bg-amber-50/30 disabled:cursor-wait disabled:opacity-70"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-800 group-hover:bg-amber-100">{parsing ? <FileSpreadsheet className="h-7 w-7 animate-pulse" /> : <UploadCloud className="h-7 w-7" />}</span><span className="mt-4 text-lg font-bold text-slate-950">{parsing ? "Reading your spreadsheet…" : "Choose a spreadsheet"}</span><span className="mt-1 text-sm text-slate-500">or drag it here · Excel or CSV</span><span className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white">{parsing ? "Please wait" : <><FileUp className="h-4 w-4" /> Browse files</>}</span><span className="mt-3 text-xs text-slate-400">.xlsx, .xls or .csv</span></button><input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" onChange={(event) => void handleFileUpload(event.target.files?.[0])} className="hidden" /></div><aside className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold text-slate-950">Before you upload</h2><ul className="mt-4 space-y-3 text-sm text-slate-600"><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span>Use one product per row and include a unique <strong className="text-slate-800">Code / SKU</strong>.</span></li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span><strong className="text-slate-800">Title, Code and MRP</strong> are required. Other details can be left blank.</span></li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span>Existing SKUs are updated. New SKUs create products.</span></li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span>Blank rows are skipped. A blank or zero selling price uses the MRP.</span></li></ul><div className="mt-5 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600"><strong className="text-slate-800">Tip:</strong> If your file has a title row above the column headers, that’s okay. We scan the first rows to find the headings.</div></aside></section>}

    {parsed && mapping && <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"><div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><FileSpreadsheet className="h-5 w-5" /></span><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{parsed.fileName}</p><p className="mt-0.5 text-xs text-slate-500">Sheet: {parsed.sheetName} · {parsed.totalDataRows} data rows · Headers found on row {parsed.headerRowIndex + 1}</p></div></div><button onClick={() => inputRef.current?.click()} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">Choose another file</button><input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" onChange={(event) => void handleFileUpload(event.target.files?.[0])} className="hidden" /></section>
      {parsed.hasLeadingBlankColumn && <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span><strong>Blank first column detected.</strong> We matched the headings automatically. Please check the required fields below before continuing.</span></div>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-950">Match spreadsheet columns</h2><p className="mt-1 text-sm text-slate-500">We guessed the matches. Check the required fields marked with an asterisk.</p></div><span className={`rounded-full px-3 py-1.5 text-xs font-bold ${mappedRequired ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>{mappedRequired ? "Required fields matched" : "Map required fields to continue"}</span></div></div><div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">{CANONICAL_IMPORT_FIELDS.map((field) => { const required = REQUIRED_FIELDS.includes(field); const selected = mapping[field]; return <label key={field} className={`block rounded-xl border p-3 ${required && selected < 0 ? "border-rose-200 bg-rose-50/50" : "border-slate-200 bg-white"}`}><span className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-slate-700"><span>{IMPORT_FIELD_LABELS[field].replace(" *", "")}{required && <span className="ml-1 text-rose-600">*</span>}</span>{selected >= 0 && <Check className="h-3.5 w-3.5 text-emerald-700" />}</span><span className="relative block"><select value={selected} onChange={(event) => updateMap(field, Number(event.target.value))} className="min-h-11 w-full appearance-none rounded-lg border border-slate-300 bg-white px-3 pr-8 text-sm text-slate-800 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-100"><option value={-1}>Not mapped</option>{parsed.headers.map((header, index) => <option key={`${index}-${header}`} value={index}>Column {index + 1}: {header.trim() || "(blank)"}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /></span></label>; })}</div></section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-950">Review rows</h2><p className="mt-1 text-sm text-slate-500">Rows with errors won’t be imported. Warnings show values we adjusted.</p></div><button type="button" disabled={!mappedRequired || !stats.ready || committing} onClick={() => void handleCommit()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"><UploadCloud className="h-4 w-4" />{committing ? "Importing…" : `Import ${stats.ready} ready ${stats.ready === 1 ? "product" : "products"}`}</button></div></div>
        <div className="grid grid-cols-2 gap-px border-b border-slate-100 bg-slate-100 sm:grid-cols-4">{[{ key: "ready" as const, label: "Ready to import", value: stats.ready, color: "text-emerald-800" }, { key: "issues" as const, label: "Warnings / errors", value: stats.errors + stats.warnings, color: "text-amber-800" }, { key: "skipped" as const, label: "Blank rows skipped", value: stats.skipped, color: "text-slate-700" }, { key: "all" as const, label: "Total rows", value: previewRows.length, color: "text-slate-900" }].map((item) => <button key={item.key} onClick={() => setRowFilter(item.key)} className={`bg-white p-3 text-left hover:bg-slate-50 ${rowFilter === item.key ? "ring-2 ring-inset ring-amber-600" : ""}`}><span className="block text-[11px] font-semibold text-slate-500">{item.label}</span><span className={`mt-1 block text-xl font-bold tabular-nums ${item.color}`}>{item.value}</span></button>)}</div>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between"><label className="relative block sm:max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find title, SKU or issue" className="min-h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm focus:border-amber-700 focus:outline-none" /></label><p className="text-xs text-slate-500">Showing {visibleRows.length} of {previewRows.length} rows</p></div>
        <div className="max-h-[620px] overflow-auto"><table className="w-full min-w-[900px] text-left text-xs"><thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Row</th><th className="px-3 py-3">Product</th><th className="px-3 py-3">SKU</th><th className="px-3 py-3">Shape / gender</th><th className="px-3 py-3">MRP / price</th><th className="px-3 py-3">Review</th><th className="px-3 py-3">Images <button type="button" onClick={()=>openImagePicker()} className="ml-2 rounded-md bg-amber-100 px-2 py-1 text-[10px] font-bold normal-case text-amber-900">Upload images / ZIP</button><input ref={imageInputRef} type="file" multiple accept=".jpg,.jpeg,.png,.webp,.zip,image/jpeg,image/png,image/webp,application/zip" onChange={(event)=>event.target.files&&void uploadImages(event.target.files)} className="hidden" /></th></tr></thead><tbody className="divide-y divide-slate-100">{visibleRows.length === 0 ? <tr><td colSpan={7} className="p-10 text-center text-sm text-slate-500">No rows match this view.</td></tr> : visibleRows.map((row) => { const sku=row.product?.variants[0]?.sku.toUpperCase()??""; const rowImages=images[sku]??[]; return <tr key={row.rowIndex} className={row.skipped ? "bg-slate-50 text-slate-400" : row.errors.length ? "bg-rose-50/60" : "hover:bg-slate-50/70"}><td className="px-3 py-3 font-mono text-slate-500">{row.rowIndex + parsed.headerRowIndex + 1}</td>{row.skipped ? <td colSpan={5} className="px-3 py-3 italic">Blank row · skipped</td> : <><td className="px-3 py-3 font-semibold text-slate-900">{row.product?.nameEn ?? "—"}</td><td className="px-3 py-3 font-mono text-slate-700">{row.product?.variants[0]?.sku ?? "—"}</td><td className="px-3 py-3 capitalize text-slate-600">{row.product ? `${row.product.frameType.replace(/_/g, " ")} · ${row.product.gender}` : "—"}</td><td className="px-3 py-3 tabular-nums text-slate-700">{row.product ? `₹${money.format(row.product.mrp)} / ₹${money.format(row.product.price)}` : "—"}</td><td className="max-w-sm px-3 py-3">{row.errors.length ? <div className="flex gap-1.5 text-rose-800"><X className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{row.errors.join(" · ")}</span></div> : row.warnings.length ? <div className="flex gap-1.5 text-amber-900"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{row.warnings.join(" · ")}</span></div> : <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><Check className="h-3.5 w-3.5" />Ready</span>}</td><td className="px-3 py-3"><button type="button" onClick={()=>openImagePicker(sku)} onDragOver={(event)=>event.preventDefault()} onDrop={(event)=>{event.preventDefault();void uploadImages(event.dataTransfer.files,sku);}} className="flex items-center gap-2 rounded-lg p-1 text-left hover:bg-slate-100">{rowImages.length?<><img src={rowImages[0].url} alt={`${sku} cover`} className="h-10 w-10 rounded-md object-cover"/><span className="text-xs font-semibold text-slate-700">{rowImages.length} image{rowImages.length===1?"":"s"}<span className="block text-[10px] text-slate-500">Click to add</span></span></>:<span className="rounded-md border border-dashed border-amber-400 px-3 py-2 text-xs font-bold text-amber-800">+ Add</span>}</button>{rowImages.length>0&&<div className="mt-1 flex gap-1">{rowImages.map((image,index)=><span key={image.url} className="relative"><img src={image.url} alt={`SKU ${sku} image ${index+1}`} className={`h-7 w-7 cursor-pointer rounded border object-cover ${index===0?"border-amber-700":"border-slate-200"}`} onClick={()=>setImages((old)=>({...old,[sku]:[image,...old[sku].filter((item)=>item.url!==image.url)]}))}/><button type="button" aria-label="Remove image" onClick={()=>setImages((old)=>({...old,[sku]:old[sku].filter((item)=>item.url!==image.url)}))} className="absolute -right-1 -top-1 rounded-full bg-rose-700 px-1 text-[9px] text-white">×</button></span>)}</div>}</td></>}</tr>;})}</tbody></table></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 p-4"><p className="text-xs text-slate-600">{stats.ready} rows will import · {stats.errors} rows with errors will be left out.</p><button type="button" disabled={!mappedRequired || !stats.ready || committing} onClick={() => void handleCommit()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"><UploadCloud className="h-4 w-4" />{committing ? "Importing…" : `Import ${stats.ready} ${stats.ready === 1 ? "product" : "products"}`}</button></div>
      </section>
    </>}
  </div>;
}

