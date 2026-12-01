import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { departmentLabel } from "@/lib/catalog";
import { formatMoney } from "@/lib/money";
import { buyerStatusLabel } from "@/lib/order-status";
import { syncBuyerOrders } from "@/lib/payments";
import { ListingGrid } from "@/components/ListingCard";
import { SignOutButton } from "@/components/SignOutButton";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading account…</p>}>
      <AccountContent />
    </Suspense>
  );
}

async function AccountContent() {
  await connection();
  const user = await requireUser();
  await syncBuyerOrders(user.id);
  const [saved, listings, purchases] = await Promise.all([
    prisma.savedListing.findMany({
      where: { userId: user.id, listing: { status: { in: ["active", "reserved", "sold"] } } },
      include: {
        listing: { include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.listing.findMany({
      where: { sellerId: user.id, status: { not: "removed" } },
      orderBy: { updatedAt: "desc" },
      take: 6,
    }),
    prisma.order.findMany({
      where: { buyerId: user.id, status: { in: ["pending", "paid", "shipped", "refunded"] } },
      include: { listing: true },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-line bg-white p-5">
        <h1 className="text-2xl font-semibold tracking-tight">{user.name}</h1>
        <p className="mt-1 text-sm text-muted">{user.email}</p>
        <p className="mt-2 text-sm text-muted">This account can buy and sell.</p>
        <p className="mt-4 text-sm">
          {user.stripeOnboardingComplete ? (
            "Bank account connected. Buyers can pay you."
          ) : (
            <Link href="/account/sales" className="font-medium text-rose">
              Add a bank account to get paid
            </Link>
          )}
        </p>
        <SignOutButton className="mt-4" />
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Your listings</h2>
          <Link href="/account/listings" className="text-sm font-semibold text-rose">
            All listings
          </Link>
        </div>
        {listings.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing for sale yet.{" "}
            <Link href="/sell" className="font-medium text-rose">
              Sell an item
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {listings.map((listing) => (
              <li key={listing.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">
                    <span className="mr-2 text-rose">{listing.initials}</span>
                    {listing.title}
                  </p>
                  <p className="text-sm text-muted">
                    {formatMoney(listing.priceCents)} · {departmentLabel(listing.department)} · {listing.status}
                  </p>
                </div>
                <Link href={`/sell/${listing.id}`} className="text-sm font-semibold text-rose">
                  Edit
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Your purchases</h2>
          <Link href="/account/orders" className="text-sm font-semibold text-rose">
            All purchases
          </Link>
        </div>
        {purchases.length === 0 ? (
          <p className="text-sm text-muted">You haven&apos;t bought anything yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {purchases.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <Link href={`/listing/${order.listingId}`} className="font-medium hover:text-rose">
                    {order.listing.initials} {order.listing.title}
                  </Link>
                  <p className="text-sm text-muted">{buyerStatusLabel(order.status)}</p>
                </div>
                <p className="font-semibold">{formatMoney(order.amountCents + order.shippingCents)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Saved items</h2>
        {saved.length === 0 ? (
          <p className="text-sm text-muted">Save a listing from its page and it will show up here.</p>
        ) : (
          <ListingGrid listings={saved.map((item) => item.listing)} />
        )}
      </section>
    </div>
  );
}
