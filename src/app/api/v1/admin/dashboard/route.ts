import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo } from "@/lib/repos/catalog";
import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";
import { ordersRepo } from "@/lib/repos/orders";
import { settingsRepo } from "@/lib/repos/settings";

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
function istDayStartMs(now: number) { return Math.floor((now + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS; }
function dateKey(iso: string) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso)); }
function num(value: string) { const result = Number(value); return Number.isFinite(result) ? result : 0; }

export async function GET(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  await expireOrdersAndReleaseCoupons();
  const now = Date.now();
  const range = req.nextUrl.searchParams.get("range") ?? "7d";
  const dayStart = istDayStartMs(now);
  let startMs: number;
  let endMs = now;
  let previousStartMs: number;
  let previousEndMs: number;
  if (range === "today") {
    startMs = dayStart; previousStartMs = dayStart - DAY_MS; previousEndMs = dayStart;
  } else if (range === "custom") {
    const from = req.nextUrl.searchParams.get("from") ?? "";
    const to = req.nextUrl.searchParams.get("to") ?? "";
    const fromMs = Date.parse(`${from}T00:00:00+05:30`);
    const toMs = Date.parse(`${to}T00:00:00+05:30`) + DAY_MS;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || !Number.isFinite(fromMs) || toMs <= fromMs || toMs - fromMs > 366 * DAY_MS) return NextResponse.json({ error: { code: "VALIDATION_FAILED", message: "Choose a valid date range of up to 366 days." } }, { status: 400 });
    startMs = fromMs; endMs = toMs; const duration = endMs - startMs; previousStartMs = startMs - duration; previousEndMs = startMs;
  } else {
    const days = range === "30d" ? 30 : 7;
    startMs = dayStart - (days - 1) * DAY_MS; previousStartMs = startMs - days * DAY_MS; previousEndMs = startMs;
  }
  const [orders, inventory, settings] = await Promise.all([
    ordersRepo.listAll(),
    catalogRepo.listInventory(),
    settingsRepo.get(),
  ]);
  const within = (o: (typeof orders)[number], start: number, end: number) => { const ms = new Date(o.placedAt).getTime(); return Number.isFinite(ms) && ms >= start && ms < end; };
  const standard = orders.filter((o) => o.orderType === "standard");
  const inRange = standard.filter((o) => within(o, startMs, endMs));
  const previous = standard.filter((o) => within(o, previousStartMs, previousEndMs));
  const gmv = (set: typeof standard) => set.filter((o) => o.orderStatus !== "cancelled" && ["confirmed", "packed", "shipped", "delivered", "returned"].includes(o.orderStatus)).reduce((sum, o) => sum + num(o.totalAmount), 0);
  const confirmed = (set: typeof standard) => set.filter((o) => ["confirmed", "packed", "shipped", "delivered", "returned"].includes(o.orderStatus));
  const gmvNow = gmv(inRange); const gmvPrev = gmv(previous);
  const confirmedNow = confirmed(inRange); const confirmedPrev = confirmed(previous);
  const rateChange = (current: number, prior: number) => prior === 0 ? null : (current - prior) / prior * 100;
  const allConfirmed = confirmed(standard);
  const dailyMap = new Map<string, number>();
  const startDate = new Date(startMs);
  const endDayCount = Math.ceil((endMs - startMs) / DAY_MS);
  for (let i = 0; i < endDayCount; i++) { const d = new Date(startDate.getTime() + i * DAY_MS); dailyMap.set(dateKey(d.toISOString()), 0); }
  for (const order of inRange) if (order.orderStatus !== "cancelled" && ["confirmed", "packed", "shipped", "delivered", "returned"].includes(order.orderStatus)) dailyMap.set(dateKey(order.placedAt), (dailyMap.get(dateKey(order.placedAt)) ?? 0) + num(order.totalAmount));
  const skuUnits = new Map<string, { sku: string; name: string; units: number }>();
  for (const order of inRange) if (order.orderStatus !== "cancelled" && ["confirmed", "packed", "shipped", "delivered", "returned"].includes(order.orderStatus)) for (const item of order.items) {
    const key = item.skuSnapshot || item.productVariantId;
    const row = skuUnits.get(key) ?? { sku: item.skuSnapshot || "SKU unavailable", name: item.productNameSnapshot, units: 0 };
    row.units += item.quantity; skuUnits.set(key, row);
  }
  const attention = {
    confirm: orders.filter((o) => o.orderStatus === "pending_payment" && (o.paymentMethod === "cod" || o.paymentStatus === "paid")).length,
    pack: orders.filter((o) => o.orderStatus === "confirmed").length,
    refunds: orders.filter((o) => o.refundStatus === "pending" || o.refundStatus === "processing" || (o.refundReviewRequired && o.refundStatus !== "completed")).length,
    returns: orders.filter((o) => (o.orderStatus === "returned" && o.returnInspection?.status !== "completed") || o.restockStatus === "pending").length,
    out: inventory.filter((row) => row.quantityOnHand - row.quantityReserved <= 0).length,
    low: inventory.filter((row) => { const available = row.quantityOnHand - row.quantityReserved; return available > 0 && available <= Math.max(row.reorderLevel, settings.lowStockAlertThreshold); }).length,
    failed: orders.filter((o) => o.paymentStatus === "failed").length,
  };
  const recentOrders = [...orders].sort((a, b) => b.placedAt.localeCompare(a.placedAt)).slice(0, 5);
  return NextResponse.json({ generatedAt: new Date(now).toISOString(), range: { key: range, start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() }, kpis: { gmv: gmvNow, gmvChange: rateChange(gmvNow, gmvPrev), confirmed: confirmedNow.length, prepaid: confirmedNow.filter((o) => o.paymentMethod === "prepaid").length, cod: confirmedNow.filter((o) => o.paymentMethod === "cod").length, confirmedChange: rateChange(confirmedNow.length, confirmedPrev.length), netRevenue: null, rtoRate: null }, attention, dailyGmv: Array.from(dailyMap, ([day, value]) => ({ day, value })), topSkus: [...skuUnits.values()].sort((a, b) => b.units - a.units || a.sku.localeCompare(b.sku)).slice(0, 5), recentOrders });
}
