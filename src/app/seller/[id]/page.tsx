import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Stars } from "@/components/Stars";
import { formatMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { sellerRating } from "@/lib/reviews";

export const metadata = { title: "Seller" };

export default function SellerPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading seller…</p>}>
      <SellerContent params={params} />
    </Suspense>
  );
}

async function SellerContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const seller = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, createdAt: true },
  });
  if (!seller) notFound();

  const [rating, sales, reviews] = await Promise.all([
    sellerRating(seller.id),
    prisma.order.findMany({
      where: { listing: { sellerId: seller.id }, status: { in: ["paid", "shipped"] } },
      include: { listing: { select: { id: true, title: true, initials: true, priceCents: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.findMany({
      where: { sellerId: seller.id },
      include: { buyer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const since = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(seller.createdAt);
  const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-line bg-white p-5">
        <h1 className="text-2xl font-semibold tracking-tight">{seller.name}</h1>
        <p className="mt-1 text-sm text-muted">Member since {since}</p>
        <div className="mt-3">
          <Stars average={rating.average} count={rating.count} />
        </div>
        <p className="mt-3 text-sm">
          {sales.length} {sales.length === 1 ? "item" : "items"} sold
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Sold</h2>
        {sales.length === 0 ? (
          <p className="text-sm text-muted">No completed sales yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {sales.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <Link href={`/listing/${order.listing.id}`} className="font-medium hover:text-rose">
                  <span className="mr-2 text-rose">{order.listing.initials}</span>
                  {order.listing.title}
                </Link>
                <p className="text-sm font-semibold">{formatMoney(order.listing.priceCents)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Reviews</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-muted">No reviews yet.</p>
        ) : (
          <ul className="space-y-3">
            {reviews.map((review) => (
              <li key={review.id} className="rounded-lg border border-line bg-white p-4">
                <Stars average={review.rating} count={1} summary={false} />
                <p className="mt-1 text-sm text-muted">
                  {review.buyer.name} · {date.format(review.createdAt)}
                </p>
                {review.comment ? <p className="mt-2 text-sm">{review.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
