import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  filterOrders,
  isOrderQueueTab,
  matchesOrderQueueTab,
} from "@/lib/admin/order-utils";
import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";
import { ordersRepo } from "@/lib/repos/orders";

function csvCell(val: unknown): string {
  let s = String(val ?? "");
  // Formula-injection safety (SRS FR-ADM-06)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  await expireOrdersAndReleaseCoupons();

  const sp = req.nextUrl.searchParams;
  const allOrders = await ordersRepo.listAll();
  const idsParam = sp.get("ids");

  let scopedOrders = allOrders;
  let filename = "aura-shades-orders.csv";

  if (idsParam) {
    const idSet = new Set(idsParam.split(",").map((s) => s.trim()).filter(Boolean));
    scopedOrders = allOrders.filter((o) => idSet.has(o.orderId));
    filename = `aura-shades-orders-selected-${scopedOrders.length}.csv`;
  } else if (
    sp.get("q") ||
    sp.get("tab") ||
    sp.get("status") ||
    sp.get("paymentMethod") ||
    sp.get("paymentStatus") ||
    sp.get("risk") ||
    sp.get("from") ||
    sp.get("to")
  ) {
    scopedOrders = filterOrders(allOrders, {
      q: sp.get("q") ?? undefined,
      status: sp.get("status") ?? undefined,
      paymentMethod: sp.get("paymentMethod") ?? undefined,
      paymentStatus: sp.get("paymentStatus") ?? undefined,
      risk: sp.get("risk") ?? undefined,
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
    });
    const tab = sp.get("tab");
    if (isOrderQueueTab(tab)) {
      scopedOrders = scopedOrders.filter((order) =>
        matchesOrderQueueTab(order, tab)
      );
    }
    filename = `aura-shades-orders-filtered-${scopedOrders.length}.csv`;
  }

  const headers = [
    "Order Number",
    "Placed At",
    "Status",
    "Payment Method",
    "Payment Status",
    "Customer",
    "Mobile",
    "City",
    "State",
    "Pincode",
    "Courier",
    "AWB",
    "Cancel Reason",
    "Refund Review",
    "Refund Status",
    "COD Verification",
    "Shipment Status",
    "Restock Status",
    "Subtotal (ex-GST)",
    "Discount (ex-GST)",
    "Tax",
    "CGST",
    "SGST",
    "IGST",
    "Shipping",
    "Total",
  ];

  const lines = [headers.map(csvCell).join(",")];
  for (const o of scopedOrders) {
    lines.push(
      [
        o.orderNumber,
        o.placedAt,
        o.orderStatus,
        o.paymentMethod,
        o.paymentStatus,
        o.shippingAddressSnapshot.recipient,
        o.shippingAddressSnapshot.mobile,
        o.shippingAddressSnapshot.city,
        o.shippingAddressSnapshot.state,
        o.shippingAddressSnapshot.pincode,
        o.courierName ?? "",
        o.awbNumber ?? "",
        o.cancelReason ?? "",
        o.refundReviewRequired ? "YES" : "NO",
        o.refundStatus ?? "",
        o.codVerification?.result ?? "",
        o.shipmentStatus ?? "",
        o.restockStatus ?? "",
        o.subtotalAmount,
        o.discountAmount,
        o.taxAmount,
        o.cgstAmount,
        o.sgstAmount,
        o.igstAmount,
        o.shippingFee,
        o.totalAmount,
      ]
        .map(csvCell)
        .join(",")
    );
  }

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
