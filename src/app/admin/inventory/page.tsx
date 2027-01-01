"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, History, PackageCheck, RefreshCw, Search, SlidersHorizontal } from "lucide-react";

interface InventoryRow {
  productId: string; productName: string; productVariantId: string; sku: string; variantLabel: string;
  warehouseId: string; quantityOnHand: number; quantityReserved: number; quantityAvailable: number;
  reorderLevel: number; lowStockAlertThreshold: number; updatedAt: string; isLowStock: boolean;
}
interface Movement {
  movementId: string; productName: string; sku: string; variantLabel: string; movementType: string;
  deltaOnHand: number; notes: string | null; createdAt: string;
}
type Filter = "all" | "low" | "out";
const number = new Intl.NumberFormat("en-IN");
const date = (value: string) => new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

export default function AdminInventoryPage() {
  const router = useRouter();
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [activeTab, setActiveTab] = useState<"stock" | "activity">("stock");
  const [adjustment, setAdjustment] = useState<{ row: InventoryRow; delta: number; type: string } | null>(null);
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/v1/admin/inventory", { cache: "no-store" });
      if (res.status === 401) { router.push("/admin/login"); return; }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Inventory could not be loaded.");
      setRows(data.rows ?? []); setMovements(data.movements ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : "Network error loading inventory."); }
    finally { setLoading(false); }
  }, [router]);
  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => ({ skus: rows.length, units: rows.reduce((sum, row) => sum + row.quantityOnHand, 0), reserved: rows.reduce((sum, row) => sum + row.quantityReserved, 0), low: rows.filter((row) => row.isLowStock && row.quantityAvailable > 0).length, out: rows.filter((row) => row.quantityAvailable === 0).length }), [rows]);
  const filtered = useMemo(() => rows.filter((row) => {
    const q = search.trim().toLowerCase();
    const matches = !q || [row.productName, row.sku, row.variantLabel].some((value) => value.toLowerCase().includes(q));
    return matches && (filter === "all" || (filter === "low" && row.isLowStock) || (filter === "out" && row.quantityAvailable === 0));
  }), [rows, search, filter]);

  const save = async () => {
    if (!adjustment) return;
    setSaving(adjustment.row.productVariantId); setError(""); setNotice("");
    try {
      const res = await fetch("/api/v1/admin/inventory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productVariantId: adjustment.row.productVariantId, deltaOnHand: adjustment.delta, movementType: adjustment.type, notes }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Stock update failed.");
      setNotice(`Stock updated for ${adjustment.row.sku}.`); setAdjustment(null); setNotes(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Network error. Stock was not updated."); }
    finally { setSaving(null); }
  };

  const openAdjustment = (row: InventoryRow, delta: number, type: string) => { setError(""); setNotes(""); setAdjustment({ row, delta, type }); };

  return <div className="space-y-6 pb-12">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-800"><Boxes className="h-4 w-4" /> Operations</div><h1 className="text-3xl font-bold tracking-tight text-slate-950">Inventory</h1><p className="mt-1 text-sm text-slate-600">Track sellable stock, reservations and every stock change.</p></div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
    </div>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[{ label: "Active SKUs", value: counts.skus, icon: Boxes, tone: "text-slate-700 bg-slate-100" }, { label: "Units on hand", value: number.format(counts.units), icon: PackageCheck, tone: "text-emerald-700 bg-emerald-50" }, { label: "Reserved", value: number.format(counts.reserved), icon: ArrowUpFromLine, tone: "text-indigo-700 bg-indigo-50" }, { label: "Needs attention", value: counts.low + counts.out, icon: AlertTriangle, tone: "text-amber-800 bg-amber-50", detail: `${counts.low} low · ${counts.out} out` }].map((card) => { const Icon = card.icon; return <article key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p><span className={`grid h-9 w-9 place-items-center rounded-xl ${card.tone}`}><Icon className="h-4 w-4" /></span></div><p className="mt-3 text-2xl font-bold tabular-nums text-slate-950">{card.value}</p>{card.detail && <p className="mt-1 text-xs text-slate-500">{card.detail}</p>}</article>; })}</section>

    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{notice}</div>}

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex gap-1 border-b border-slate-200 px-3 pt-3"><button onClick={() => setActiveTab("stock")} className={`min-h-10 rounded-t-lg px-4 text-sm font-semibold ${activeTab === "stock" ? "border-b-2 border-amber-700 text-slate-950" : "text-slate-500 hover:text-slate-800"}`}>Stock levels</button><button onClick={() => setActiveTab("activity")} className={`inline-flex min-h-10 items-center gap-2 rounded-t-lg px-4 text-sm font-semibold ${activeTab === "activity" ? "border-b-2 border-amber-700 text-slate-950" : "text-slate-500 hover:text-slate-800"}`}><History className="h-4 w-4" /> Movement history</button></div>
      {activeTab === "stock" ? <>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between"><label className="relative block w-full lg:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product, variant or SKU" className="min-h-11 w-full rounded-xl border border-slate-300 pl-10 pr-3 text-sm outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-100" /></label><div className="flex items-center gap-2 overflow-x-auto"><SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-500" />{([ ["all", `All · ${rows.length}`], ["low", `Low stock · ${counts.low}`], ["out", `Out of stock · ${counts.out}`] ] as const).map(([key, label]) => <button key={key} onClick={() => setFilter(key)} className={`min-h-10 shrink-0 rounded-full border px-3 text-xs font-semibold ${filter === key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{label}</button>)}</div></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Product / SKU</th><th className="px-4 py-3">On hand</th><th className="px-4 py-3">Reserved</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Alert at</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Stock actions</th></tr></thead><tbody className="divide-y divide-slate-100">{loading && rows.length === 0 ? <tr><td colSpan={7} className="p-10 text-center text-slate-500">Loading inventory…</td></tr> : filtered.length === 0 ? <tr><td colSpan={7} className="p-10 text-center text-slate-500">No inventory matches these filters.</td></tr> : filtered.map((row) => <tr key={row.productVariantId} className="hover:bg-slate-50/70"><td className="px-4 py-3"><p className="font-semibold text-slate-900">{row.productName}</p><p className="mt-0.5 text-xs text-slate-500">{row.variantLabel}</p><code className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">{row.sku || "No SKU"}</code></td><td className="px-4 py-3 font-semibold tabular-nums">{number.format(row.quantityOnHand)}</td><td className="px-4 py-3 tabular-nums text-slate-600">{number.format(row.quantityReserved)}</td><td className="px-4 py-3 font-bold tabular-nums text-slate-950">{number.format(row.quantityAvailable)}</td><td className="px-4 py-3 tabular-nums text-slate-600">{number.format(row.lowStockAlertThreshold)}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${row.quantityAvailable === 0 ? "bg-rose-100 text-rose-800" : row.isLowStock ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}>{row.quantityAvailable === 0 ? "Out of stock" : row.isLowStock ? "Low stock" : "In stock"}</span></td><td className="px-4 py-3"><div className="flex justify-end gap-2"><button onClick={() => openAdjustment(row, 1, "purchase_receipt")} aria-label={`Receive one ${row.sku}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"><ArrowDownToLine className="h-3.5 w-3.5" /> Receive</button><button onClick={() => openAdjustment(row, 0, "manual_adjust")} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100">Adjust</button></div></td></tr>)}</tbody></table></div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500"><span>Showing {filtered.length} of {rows.length} SKUs</span><span>Alert threshold is the higher of the SKU reorder level and store setting.</span></div>
      </> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Product / SKU</th><th className="px-4 py-3">Movement</th><th className="px-4 py-3">Change</th><th className="px-4 py-3">Note</th></tr></thead><tbody className="divide-y divide-slate-100">{movements.length === 0 ? <tr><td colSpan={5} className="p-10 text-center text-slate-500">No stock movements recorded yet.</td></tr> : movements.map((movement) => <tr key={movement.movementId}><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{date(movement.createdAt)}</td><td className="px-4 py-3"><p className="font-semibold">{movement.productName}</p><code className="text-xs text-slate-500">{movement.sku} · {movement.variantLabel}</code></td><td className="px-4 py-3 capitalize text-slate-700">{movement.movementType.replace(/_/g, " ")}</td><td className={`px-4 py-3 font-bold tabular-nums ${movement.deltaOnHand >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{movement.deltaOnHand > 0 ? "+" : ""}{movement.deltaOnHand}</td><td className="px-4 py-3 text-slate-600">{movement.notes || "—"}</td></tr>)}</tbody></table></div>}
    </section>

    {adjustment && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdjustment(null); }}><form onSubmit={(event) => { event.preventDefault(); void save(); }} className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"><div><p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Inventory update</p><h2 className="mt-1 text-xl font-bold text-slate-950">{adjustment.type === "purchase_receipt" ? "Receive stock" : "Adjust stock"}</h2><p className="mt-1 text-sm text-slate-600">{adjustment.row.productName} · {adjustment.row.sku}</p></div><label className="block text-sm font-semibold text-slate-700">Quantity change<input autoFocus type="number" step="1" required value={adjustment.delta} onChange={(event) => setAdjustment({ ...adjustment, delta: Number(event.target.value) })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm" /><span className="mt-1 block text-xs font-normal text-slate-500">Use a positive number to add stock, or a negative number to remove stock. {adjustment.row.quantityReserved} units are reserved.</span></label><label className="block text-sm font-semibold text-slate-700">Reason<select value={adjustment.type} onChange={(event) => setAdjustment({ ...adjustment, type: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="purchase_receipt">Purchase receipt</option><option value="opening_stock">Opening stock</option><option value="manual_adjust">Manual adjustment</option><option value="damage_writeoff">Damaged / written off</option></select></label><label className="block text-sm font-semibold text-slate-700">Note <span className="font-normal text-slate-400">(optional)</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} rows={3} placeholder="Add context for the stock ledger" className="mt-1 w-full resize-y rounded-xl border border-slate-300 px-3 py-2 text-sm" /></label>{error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}<div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setAdjustment(null)} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700">Cancel</button><button disabled={saving !== null} className="min-h-11 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60">{saving ? "Saving…" : "Save stock change"}</button></div></form></div>}
  </div>;
}
