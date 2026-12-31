import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ordersRepo } from "@/lib/repos/orders";

function csvCell(val: unknown): string {
  let s = String(val ?? "");
  // Formula-injection safety (SRS FR-ADM-06)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const orders = await ordersRepo.listAll();
  const headers = [
    "Order Number",
    "Placed At",
    "Status",
    "Payment Method",
    "Payment Status",
    "Customer",
    "Mobile",
    "State",
    "Pincode",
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
  for (const o of orders) {
    lines.push(
      [
        o.orderNumber,
        o.placedAt,
        o.orderStatus,
        o.paymentMethod,
        o.paymentStatus,
        o.shippingAddressSnapshot.recipient,
        o.shippingAddressSnapshot.mobile,
        o.shippingAddressSnapshot.state,
        o.shippingAddressSnapshot.pincode,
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
      "Content-Disposition": `attachment; filename="aura-shades-orders.csv"`,
    },
  });
}
