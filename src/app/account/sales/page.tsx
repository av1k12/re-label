import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { beginStripeOnboarding, markShipped, refundOrder } from "@/lib/actions/commerce";
import { markSalesSeen } from "@/lib/alerts";
import { formatAddress, readAddress } from "@/lib/address";
import { AcknowledgeSales } from "@/components/AcknowledgeSales";
import { CopyAddress } from "@/components/CopyAddress";
import { TrackingLine } from "@/components/TrackingLine";
import { MarkShippedButton, RefundButton } from "@/components/OrderButtons";
import { createOnboardingLink, syncStripeAccount } from "@/lib/connect";
import { isHttpsUrl, readParam } from "@/lib/http";
import { formatMoney } from "@/lib/money";
import { sellerStatusLabel } from "@/lib/order-status";
import { syncSellerOrders } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { stripeConfigured } from "@/lib/stripe";
import { primaryButton, textInput } from "@/lib/styles";

export const metadata = { title: "Sales" };

export default function SalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading sales…</p>}>
      <SalesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SalesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const user = await requireUser();
  const params = await searchParams;
  const stripeFlag = readParam(params, "stripe");
  let error = readParam(params, "error");

  if (stripeFlag === "refresh") {
    const result = await createOnboardingLink(user);
    if ("url" in result) redirect(result.url);
    error = result.error;
  }

  const synced = stripeFlag === "return" ? await syncStripeAccount(user.id) : user;
  const seller = synced ?? user;
  await syncSellerOrders(seller.id);
  await markSalesSeen(seller.id);

  const orders = await prisma.order.findMany({
    where: {
      listing: { sellerId: seller.id },
      status: { in: ["pending", "paid", "shipped", "refunded"] },
    },
    include: { listing: true, buyer: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <AcknowledgeSales />
      <section className="rounded-lg border border-line bg-white p-5">
        <h1 className="text-2xl font-semibold tracking-tight">Sales</h1>
        {!stripeConfigured() ? (
          <p className="mt-2 text-sm text-muted">
            Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET to turn on payouts and checkout. Use test keys while you
            build.
          </p>
        ) : seller.stripeOnboardingComplete ? (
          <p className="mt-2 text-sm">Payouts are ready. Buyers can purchase your published listings.</p>
        ) : (
          <p className="mt-2 text-sm">
            You can publish listings now. Buyers can purchase them after you add a bank account.
          </p>
        )}
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
        {stripeConfigured() ? (
          <form action={beginStripeOnboarding} className="mt-4">
            <button type="submit" className={primaryButton}>
              {seller.stripeOnboardingComplete ? "Open Stripe dashboard" : "Set up payouts"}
            </button>
          </form>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Orders</h2>
        {orders.length === 0 ? (
          <p className="text-sm text-muted">No sales yet.</p>
        ) : (
          <ul className="space-y-3">
            {orders.map((order) => {
              const address = readAddress(order.shippingAddress);
              const addressText = address ? formatAddress(address) : "";
              const payout = order.amountCents - order.feeCents + order.shippingCents;
              return (
                <li key={order.id} className="rounded-lg border border-line bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">
                        {order.listing.initials} {order.listing.title}
                      </p>
                      <p className="text-sm font-semibold">{sellerStatusLabel(order.status)}</p>
                      <p className="text-sm text-muted">{order.buyer.name}</p>
                    </div>
                    <div className="text-right">
                      {order.status === "refunded" ? (
                        <>
                          <p className="font-semibold">{formatMoney(0)}</p>
                          <p className="text-sm text-muted">Refunded</p>
                        </>
                      ) : (
                        <>
                          <p className="font-semibold">{formatMoney(payout)}</p>
                          <p className="text-sm text-muted">You receive</p>
                        </>
                      )}
                    </div>
                  </div>
                  {order.listing.sourceUrl && order.status !== "refunded" ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface px-3 py-2">
                      <p className="text-sm text-muted">Order this item and ship it to the address below.</p>
                      {isHttpsUrl(order.listing.sourceUrl) ? (
                        <a
                          href={order.listing.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-semibold text-rose"
                        >
                          Buy this item
                        </a>
                      ) : (
                        <span className="break-all text-sm text-muted">{order.listing.sourceUrl}</span>
                      )}
                    </div>
                  ) : null}
                  {address ? (
                    <div className="mt-4">
                      <p className="text-sm font-medium">Ship to</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{addressText}</p>
                      <div className="mt-3">
                        <CopyAddress text={addressText} />
                      </div>
                    </div>
                  ) : null}
                  {order.trackingNumber ? <TrackingLine number={order.trackingNumber} /> : null}
                  {order.status === "paid" ? (
                    <div className="mt-4 space-y-3">
                      <p className="text-sm text-muted">
                        Buy the postage yourself, then paste the tracking number.
                      </p>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <form action={markShipped} className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                          <input type="hidden" name="orderId" value={order.id} />
                          <label className="sr-only" htmlFor={`tracking-${order.id}`}>
                            Tracking number
                          </label>
                          <input
                            id={`tracking-${order.id}`}
                            name="trackingNumber"
                            placeholder="Tracking number"
                            className={`${textInput} min-w-0 sm:w-auto sm:flex-1`}
                          />
                          <MarkShippedButton />
                        </form>
                        <form action={refundOrder} className="shrink-0">
                          <input type="hidden" name="orderId" value={order.id} />
                          <RefundButton />
                        </form>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
