import { Suspense } from "react";
import { connection } from "next/server";
import { adminLogin, adminLogout } from "@/lib/actions/admin";
import { adminAuthed } from "@/lib/admin-auth";
import { readParam } from "@/lib/http";
import { formatMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { primaryButton, textInput } from "@/lib/styles";

export const metadata = {
  title: "Desk",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 50;

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}

function when(date: Date) {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function PageNav({ page, hasPrev, hasNext }: { page: number; hasPrev: boolean; hasNext: boolean }) {
  return (
    <div className="flex items-center gap-4 text-sm">
      {hasPrev ? (
        <a href={`/admin?page=${page - 1}`} className="text-muted hover:text-foreground">
          ← Previous
        </a>
      ) : (
        <span className="text-muted opacity-50">← Previous</span>
      )}
      <span className="text-muted">Page {page}</span>
      {hasNext ? (
        <a href={`/admin?page=${page + 1}`} className="text-muted hover:text-foreground">
          Next →
        </a>
      ) : (
        <span className="text-muted opacity-50">Next →</span>
      )}
    </div>
  );
}

async function AdminContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  if (!(await adminAuthed())) {
    const error = readParam(params, "error");
    const wrong = error === "1";
    const locked = error === "locked";
    return (
      <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Desk</h1>
        <p className="mt-2 text-sm text-muted">This page is private.</p>
        <form action={adminLogin} className="mt-5 space-y-3">
          <label className="block text-sm font-medium" htmlFor="password">
            Password
          </label>
          <input id="password" name="password" type="password" autoComplete="current-password" className={textInput} />
          {wrong ? <p className="text-sm text-danger">That password is wrong.</p> : null}
          {locked ? <p className="text-sm text-danger">Too many attempts. Try again later.</p> : null}
          <button type="submit" className={primaryButton}>
            Open
          </button>
        </form>
      </div>
    );
  }

  const rawPage = Number.parseInt(readParam(params, "page") || "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const skip = (page - 1) * PAGE_SIZE;
  // Recent activity merges three sources, so each source is fetched up to
  // the end of the current page and the merged list is sliced to this page.
  const activityWindow = page * PAGE_SIZE;

  const [
    users,
    userCount,
    listingCount,
    orderCount,
    messages,
    reviews,
    watches,
    completedReferrals,
    listings,
    orders,
    recentUsers,
    grants,
    referrals,
  ] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip,
      include: {
        _count: {
          select: { listings: true, orders: true, reviewsWritten: true, messagesSent: true, savedListings: true },
        },
      },
    }),
    prisma.user.count(),
    prisma.listing.count(),
    prisma.order.count({ where: { status: { not: "expired" } } }),
    prisma.message.count(),
    prisma.review.count(),
    prisma.initialWatch.count(),
    prisma.referral.count({ where: { status: "completed" } }),
    prisma.listing.findMany({
      orderBy: { createdAt: "desc" },
      take: activityWindow,
      include: { seller: { select: { name: true } } },
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: activityWindow,
      include: {
        buyer: { select: { name: true } },
        listing: { select: { title: true, initials: true, sellerId: true, seller: { select: { name: true } } } },
      },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: activityWindow,
      select: { name: true, createdAt: true },
    }),
    prisma.promoGrant.findMany({
      orderBy: { createdAt: "asc" },
      take: PAGE_SIZE,
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.referral.findMany({
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      include: {
        referrer: { select: { name: true } },
        referredUser: { select: { name: true } },
      },
    }),
  ]);

  // Sales counts only for the users shown on this page, so the query stays
  // bounded instead of loading every order.
  const sellerOrders = await prisma.order.findMany({
    where: { status: { not: "expired" }, listing: { sellerId: { in: users.map((user) => user.id) } } },
    select: { listing: { select: { sellerId: true } } },
  });
  const salesBySeller = new Map<string, number>();
  for (const order of sellerOrders) {
    salesBySeller.set(order.listing.sellerId, (salesBySeller.get(order.listing.sellerId) ?? 0) + 1);
  }

  const mergedActivity = [
    ...recentUsers.map((user) => ({
      at: user.createdAt,
      text: `${user.name} joined`,
    })),
    ...listings.map((listing) => ({
      at: listing.createdAt,
      text: `${listing.seller.name} listed ${listing.initials} ${listing.title} (${listing.status})`,
    })),
    ...orders
      .filter((order) => order.status !== "expired")
      .map((order) => ({
        at: order.createdAt,
        text: `${order.buyer.name} ${order.status} ${order.listing.initials} ${order.listing.title} from ${order.listing.seller.name} · ${formatMoney(order.amountCents + order.shippingCents)}`,
      })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const activity = mergedActivity.slice(skip, skip + PAGE_SIZE);

  const hasMorePeople = skip + users.length < userCount;
  const hasMoreActivity = mergedActivity.length > skip + PAGE_SIZE;
  const hasPrev = page > 1;
  const hasNext = hasMorePeople || hasMoreActivity;

  const cards = [
    ["Users", String(userCount)],
    ["Listings", String(listingCount)],
    ["Orders", String(orderCount)],
    ["Messages", String(messages)],
    ["Reviews", String(reviews)],
    ["Initial alerts", String(watches)],
    ["Referrals", String(completedReferrals)],
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Desk</h1>
        <form action={adminLogout}>
          <button type="submit" className="text-sm text-muted hover:text-foreground">
            Lock
          </button>
        </form>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line bg-white p-4">
            <p className="text-2xl font-semibold">{value}</p>
            <p className="text-sm text-muted">{label}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">People</h2>
        <ul className="space-y-3">
          {users.map((user) => (
            <li key={user.id} className="rounded-lg border border-line bg-white p-4">
              <p className="font-medium">{user.name}</p>
              <p className="text-sm text-muted">{user.email}</p>
              <p className="mt-2 text-sm">
                Joined {when(user.createdAt)}
                {user.stripeOnboardingComplete ? " · Payouts ready" : ""}
              </p>
              <p className="mt-1 text-sm text-muted">
                {user._count.listings} listings · {user._count.orders} purchases · {salesBySeller.get(user.id) ?? 0}{" "}
                sales · {user._count.messagesSent} messages · {user._count.reviewsWritten} reviews ·{" "}
                {user._count.savedListings} saved
              </p>
            </li>
          ))}
        </ul>
        {users.length === 0 ? <p className="text-sm text-muted">No people on this page.</p> : null}
        <PageNav page={page} hasPrev={hasPrev} hasNext={hasNext} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Promo payouts</h2>
        {grants.length === 0 ? (
          <p className="text-sm text-muted">No one has earned the promo payout yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
              {grants.map((grant) => (
                <li key={grant.id} className="px-4 py-3 text-sm">
                  <p className="font-medium">{grant.user.name}</p>
                  <p className="text-muted">{grant.user.email}</p>
                  <p className="mt-1">
                    {formatMoney(grant.amountCents)} on {when(grant.createdAt)} ·{" "}
                    {grant.payoutStatus === "paid" ? "paid" : "payout pending"}
                  </p>
                </li>
              ))}
            </ul>
            {grants.length === PAGE_SIZE ? (
              <p className="text-sm text-muted">Showing the first {PAGE_SIZE} promo payouts.</p>
            ) : null}
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Referrals</h2>
        {referrals.length === 0 ? (
          <p className="text-sm text-muted">No referrals yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
              {referrals.map((referral) => (
                <li key={referral.id} className="px-4 py-3 text-sm">
                  <p className="font-medium">
                    {referral.referrer.name} invited {referral.referredUser.name}
                  </p>
                  <p className="text-muted">
                    {referral.status} · {when(referral.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
            {referrals.length === PAGE_SIZE ? (
              <p className="text-sm text-muted">Showing the first {PAGE_SIZE} referrals.</p>
            ) : null}
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-muted">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {activity.map((item, index) => (
              <li key={`${item.at.toISOString()}-${index}`} className="px-4 py-3 text-sm">
                <p>{item.text}</p>
                <p className="text-muted">{when(item.at)}</p>
              </li>
            ))}
          </ul>
        )}
        <PageNav page={page} hasPrev={hasPrev} hasNext={hasNext} />
      </section>
    </div>
  );
}
