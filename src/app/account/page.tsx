import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { departmentLabel } from "@/lib/catalog";
import { GIFT_LIMIT, GIFT_LISTINGS, GIFT_SALES } from "@/lib/gift-card";
import { formatMoney } from "@/lib/money";
import { buyerStatusLabel } from "@/lib/order-status";
import { syncBuyerOrders } from "@/lib/payments";
import { CopyInviteLink } from "@/components/CopyInviteLink";
import { ListingGrid } from "@/components/ListingCard";
import { SignOutButton } from "@/components/SignOutButton";
import { resendVerificationEmail } from "@/lib/actions/auth";
import { readParam } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { secondaryButton } from "@/lib/styles";

export const metadata = { title: "Account" };

export default function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading account…</p>}>
      <AccountContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const user = await requireUser();
  const params = await searchParams;
  const resent = readParam(params, "resent") === "1";
  await syncBuyerOrders(user.id);
  const [saved, listings, purchases, counted, sales, grants, ownGrant, referralCount, sourcedCount] = await Promise.all([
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
    prisma.listing.count({ where: { sellerId: user.id, promoCounted: true } }),
    prisma.order.count({
      where: { listing: { sellerId: user.id }, status: { in: ["paid", "shipped"] } },
    }),
    prisma.promoGrant.count(),
    prisma.promoGrant.findUnique({ where: { userId: user.id } }),
    prisma.referral.count({ where: { referrerId: user.id, status: "completed" } }),
    prisma.listing.count({ where: { sellerId: user.id, sourceUrl: { not: null }, status: { not: "removed" } } }),
  ]);
  const spotsLeft = Math.max(0, GIFT_LIMIT - grants);

  return (
    <div className="space-y-8">
      {!user.emailVerifiedAt ? (
        <section className="rounded-lg border border-line bg-blush p-5">
          <h2 className="font-semibold">Verify your email to list and buy</h2>
          <p className="mt-1 text-sm text-muted">
            We sent a verification link to {user.email}. Verify it to unlock listing, buying, and promo rewards.
          </p>
          {resent ? <p className="mt-2 text-sm text-muted">Verification email sent. Check your inbox.</p> : null}
          <form action={resendVerificationEmail} className="mt-3">
            <input type="hidden" name="redirectTo" value="/account" />
            <button type="submit" className={secondaryButton}>
              Resend verification email
            </button>
          </form>
        </section>
      ) : null}
      <section className="rounded-lg border border-line bg-white p-5">
        <h1 className="text-2xl font-semibold tracking-tight">{user.name}</h1>
        <p className="mt-1 text-sm text-muted">{user.email}</p>
        <p className="mt-2 text-sm text-muted">This account can buy and sell.</p>
        {user.creditCents > 0 ? (
          <p className="mt-2 text-sm">Gift card balance {formatMoney(user.creditCents)}</p>
        ) : null}
        {!ownGrant && spotsLeft > 0 ? (
          <p className="mt-2 text-sm text-muted">
            {counted} of {GIFT_LISTINGS} published listings and {sales} of {GIFT_SALES} sales toward $10 cash.{" "}
            {spotsLeft} of {GIFT_LIMIT} spots left.
          </p>
        ) : null}
        {ownGrant?.payoutStatus === "pending" ? (
          <p className="mt-2 text-sm text-muted">Your $10 cash payout is on its way.</p>
        ) : null}
        <p className="mt-4 text-sm">
          {user.stripeOnboardingComplete ? (
            "Bank account connected. Buyers can pay you."
          ) : (
            <Link href="/account/sales" className="font-medium text-rose">
              Add a bank account to get paid
            </Link>
          )}
        </p>
        {sourcedCount > 0 ? (
          <p className="mt-3 text-sm">
            <Link href="/account/sourcing" className="font-semibold text-rose">
              Sourcing links ({sourcedCount})
            </Link>
          </p>
        ) : null}
        <SignOutButton className="mt-4" />
      </section>
      <section id="invite" className="scroll-mt-24 rounded-lg border border-line bg-white p-5">
        <h2 className="text-lg font-semibold">Invite friends</h2>
        <p className="mt-2 text-sm text-muted">
          Share this link. Your friend ships free on their first order, and you earn free shipping when they buy.
        </p>
        <p className="mt-2 break-all text-sm font-medium">/signup?ref={user.referralCode ?? ""}</p>
        {user.referralCode ? (
          <div className="mt-3">
            <CopyInviteLink code={user.referralCode} />
          </div>
        ) : null}
        <p className="mt-2 text-sm text-muted">
          {referralCount} friend{referralCount === 1 ? "" : "s"} bought · Free shipping credits: {user.freeShippingCredits}
        </p>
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
