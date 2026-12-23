import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CopyAddress } from "@/components/CopyAddress";
import { SourcingExport } from "@/components/SourcingExport";
import { formatAddress, readAddress } from "@/lib/address";
import { isHttpsUrl } from "@/lib/http";
import { formatMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Sourcing" };

// Rough card processing cost, used only for the profit estimate on this private page.
function cardFeeCents(totalCents: number) {
  return Math.round(totalCents * 0.029) + 30;
}

export default function SourcingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading sourcing…</p>}>
      <SourcingContent />
    </Suspense>
  );
}

async function SourcingContent() {
  await connection();
  const user = await requireUser();

  const [listings, toOrder] = await Promise.all([
    prisma.listing.findMany({
      where: { sellerId: user.id, sourceUrl: { not: null }, status: { not: "removed" } },
      include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.order.findMany({
      where: { status: "paid", listing: { sellerId: user.id, sourceUrl: { not: null } } },
      include: { listing: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const rows = listings.map((listing) => ({
    initials: listing.initials,
    title: listing.title,
    status: listing.status,
    priceCents: listing.priceCents,
    originalPriceCents: listing.originalPriceCents,
    url: listing.sourceUrl ?? "",
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sourcing</h1>
        <p className="mt-1 text-sm text-muted">
          Where to buy each item. Only you can see this page. Profit is an estimate after card fees, before sales tax.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Needs ordering ({toOrder.length})</h2>
        {toOrder.length === 0 ? (
          <p className="text-sm text-muted">No paid orders waiting. New sales show up here with the link and address.</p>
        ) : (
          <ul className="space-y-3">
            {toOrder.map((order) => {
              const address = readAddress(order.shippingAddress);
              const text = address ? formatAddress(address) : "";
              return (
                <li key={order.id} className="rounded-lg border border-line bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="font-medium">
                      <span className="mr-2 text-rose">{order.listing.initials}</span>
                      {order.listing.title}
                    </p>
                    {isHttpsUrl(order.listing.sourceUrl) ? (
                      <a
                        href={order.listing.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-rose"
                      >
                        Buy this item
                      </a>
                    ) : order.listing.sourceUrl ? (
                      <span className="break-all text-sm text-muted">{order.listing.sourceUrl}</span>
                    ) : null}
                  </div>
                  {address ? (
                    <div className="mt-3">
                      <p className="whitespace-pre-wrap text-sm">{text}</p>
                      <div className="mt-2">
                        <CopyAddress text={text} />
                      </div>
                    </div>
                  ) : null}
                  <Link href="/account/sales" className="mt-3 inline-block text-sm font-semibold text-rose">
                    Add tracking on Sales
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">All items ({listings.length})</h2>
          {rows.length > 0 ? <SourcingExport rows={rows} /> : null}
        </div>
        {listings.length === 0 ? (
          <p className="text-sm text-muted">No sourced listings yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {listings.map((listing) => {
              const image = listing.images[0];
              const cost = listing.originalPriceCents;
              const profit =
                cost == null
                  ? null
                  : listing.priceCents + listing.shippingCents - cardFeeCents(listing.priceCents + listing.shippingCents) - cost;
              return (
                <li key={listing.id} className="flex items-center gap-3 px-3 py-3">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image.url} alt="" className="h-14 w-14 shrink-0 rounded-md object-cover" />
                  ) : (
                    <div className="h-14 w-14 shrink-0 rounded-md bg-blush" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      <span className="mr-2 text-rose">{listing.initials}</span>
                      {listing.title}
                    </p>
                    <p className="text-sm text-muted">
                      Sell {formatMoney(listing.priceCents)}
                      {cost != null ? ` · Buy ${formatMoney(cost)}` : ""}
                      {profit != null ? ` · Est. ${profit < 0 ? "-" : ""}${formatMoney(Math.abs(profit))}` : ""}
                      {` · ${listing.status}`}
                    </p>
                  </div>
                  {isHttpsUrl(listing.sourceUrl) ? (
                    <a
                      href={listing.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-sm font-semibold text-rose"
                    >
                      Buy
                    </a>
                  ) : listing.sourceUrl ? (
                    <span className="shrink-0 break-all text-sm text-muted">{listing.sourceUrl}</span>
                  ) : null}
                  <Link href={`/sell/${listing.id}`} className="shrink-0 text-sm font-semibold text-muted">
                    Edit
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
