import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { getMessages, normalizeLocale } from "@/lib/i18n";
import { ordersRepo } from "@/lib/repos/orders";

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: rawLocale, id } = await params;
  const locale = normalizeLocale(rawLocale);
  const messages = getMessages(locale);

  const order = await ordersRepo.findById(id);
  if (!order) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-lg font-bold text-slate-900">
          {messages.order.notFound}
        </p>
        <Link
          href={`/${locale}/products`}
          className="mt-5 inline-flex min-h-[46px] items-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white"
        >
          {messages.order.shopMore}
        </Link>
      </div>
    );
  }

  const confirmed = order.orderStatus === "confirmed";
  const addr = order.shippingAddressSnapshot;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center sm:p-8">
        {confirmed ? (
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
        ) : (
          <Clock className="mx-auto h-14 w-14 text-amber-500" />
        )}
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">
          {confirmed
            ? messages.order.confirmedTitle
            : messages.order.pendingTitle}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {messages.order.confirmedSub}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 text-left text-xs sm:grid-cols-4">
          <div>
            <p className="text-slate-500">{messages.order.orderNumber}</p>
            <p className="mt-0.5 font-bold text-slate-900">
              {order.orderNumber}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{messages.order.status}</p>
            <p className="mt-0.5 font-bold uppercase text-emerald-700">
              {order.orderStatus}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{messages.order.paymentStatus}</p>
            <p className="mt-0.5 font-bold uppercase text-slate-900">
              {order.paymentStatus}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{messages.order.paymentMethod}</p>
            <p className="mt-0.5 font-bold uppercase text-slate-900">
              {order.paymentMethod}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
          <h2 className="font-bold text-slate-900">
            {messages.order.deliverTo}
          </h2>
          <p className="mt-2 font-semibold text-slate-800">{addr.recipient}</p>
          <p className="text-slate-600">
            {addr.line1}
            {addr.line2 ? `, ${addr.line2}` : ""}
          </p>
          <p className="text-slate-600">
            {addr.city}, {addr.state} - {addr.pincode}
          </p>
          <p className="mt-1 text-slate-600">+91 {addr.mobile}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
          <h2 className="font-bold text-slate-900">
            {messages.checkout.summaryTitle}
          </h2>
          <div className="mt-2 space-y-1.5 text-slate-600">
            <div className="flex justify-between">
              <span>{messages.cart.taxableSubtotal}</span>
              <span>₹{order.subtotalAmount}</span>
            </div>
            <div className="flex justify-between">
              <span>Discount (ex-GST)</span>
              <span>-₹{order.discountAmount}</span>
            </div>
            {order.gstType === "intra_state" ? (
              <>
                <div className="flex justify-between text-xs">
                  <span>{messages.cart.cgst}</span>
                  <span>₹{order.cgstAmount}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span>{messages.cart.sgst}</span>
                  <span>₹{order.sgstAmount}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-xs">
                <span>{messages.cart.igst}</span>
                <span>₹{order.igstAmount}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>{messages.cart.shipping}</span>
              <span>₹{order.shippingFee}</span>
            </div>
            <div className="flex justify-between border-t pt-2 text-base font-extrabold text-slate-900">
              <span>{messages.cart.total}</span>
              <span>₹{order.totalAmount}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
        <h2 className="font-bold text-slate-900">{messages.order.items}</h2>
        <div className="mt-3 space-y-2">
          {order.items.map((item) => (
            <div
              key={item.orderItemId}
              className="flex justify-between text-slate-700"
            >
              <span>
                {item.productNameSnapshot} × {item.quantity}
              </span>
              <span className="font-semibold text-slate-900">
                ₹{item.lineTotal}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href={`/${locale}`}
          className="inline-flex min-h-[46px] items-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          {messages.order.backHome}
        </Link>
        <Link
          href={`/${locale}/products`}
          className="inline-flex min-h-[46px] items-center rounded-xl bg-slate-900 px-6 text-sm font-bold text-white hover:bg-slate-800"
        >
          {messages.order.shopMore}
        </Link>
      </div>
    </div>
  );
}
