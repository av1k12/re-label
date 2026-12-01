import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { leaveReview } from "@/lib/actions/reviews";
import { formatAddress, readAddress } from "@/lib/address";
import { TrackingLine } from "@/components/TrackingLine";
import { readParam } from "@/lib/http";
import { formatMoney } from "@/lib/money";
import { buyerStatusLabel } from "@/lib/order-status";
import { syncBuyerOrders, syncCheckoutSession } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { primaryButton, textArea } from "@/lib/styles";

export const metadata = { title: "Purchases" };

export default function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading purchases…</p>}>
      <OrdersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function OrdersContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const user = await requireUser();
  const params = await searchParams;
  const sessionId = readParam(params, "session_id");
  const error = readParam(params, "error");
  await syncBuyerOrders(user.id);
  if (sessionId) await syncCheckoutSession(sessionId, user.id);
  const orders = await prisma.order.findMany({
    where: { buyerId: user.id, status: { in: ["pending", "paid", "shipped", "refunded"] } },
    include: { listing: true, review: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Purchases</h1>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {orders.some((order) => order.status === "pending") ? (
        <p className="rounded-md border border-line bg-white px-3 py-2 text-sm">Confirming your payment…</p>
      ) : null}
      {orders.length === 0 ? (
        <p className="text-sm text-muted">You haven&apos;t bought anything yet.</p>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => {
            const address = readAddress(order.shippingAddress);
            const total = order.amountCents + order.shippingCents;
            return (
              <li key={order.id} className="rounded-lg border border-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link href={`/listing/${order.listingId}`} className="font-medium hover:text-rose">
                      {order.listing.initials} {order.listing.title}
                    </Link>
                    <p className="text-sm text-muted">{buyerStatusLabel(order.status)}</p>
                  </div>
                  <p className="font-semibold">{formatMoney(total)}</p>
                </div>
                {order.status === "shipped" ? (
                  <p className="mt-3 text-sm">Congrats on completing your purchase.</p>
                ) : null}
                {order.trackingNumber ? <TrackingLine number={order.trackingNumber} /> : null}
                {(order.status === "paid" || order.status === "shipped") && !order.review ? (
                  <form action={leaveReview} className="mt-4 space-y-3">
                    <input type="hidden" name="orderId" value={order.id} />
                    <fieldset>
                      <legend className="text-sm font-medium">Rate this seller</legend>
                      <div className="mt-2 flex flex-wrap gap-3">
                        {[1, 2, 3, 4, 5].map((score) => (
                          <label key={score} className="inline-flex items-center gap-1 text-sm">
                            <input type="radio" name="rating" value={score} required={score === 1} />
                            {score}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <label className="block text-sm font-medium" htmlFor={`comment-${order.id}`}>
                      Comment
                    </label>
                    <textarea id={`comment-${order.id}`} name="comment" maxLength={500} className={textArea} />
                    <button type="submit" className={primaryButton}>
                      Leave a review
                    </button>
                  </form>
                ) : null}
                {address ? (
                  <div className="mt-3">
                    <p className="text-sm font-medium">Ship to</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{formatAddress(address)}</p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
