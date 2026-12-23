import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BuyBox } from "@/components/BuyBox";
import { Gallery } from "@/components/Gallery";
import { departmentLabel } from "@/lib/catalog";
import { readParam } from "@/lib/http";
import { cancelPendingOrder, releaseExpiredHolds, unitsAvailable } from "@/lib/holds";
import { prisma } from "@/lib/prisma";
import { currentUser } from "@/lib/session";
import { sellerRating } from "@/lib/reviews";
import { stripeConfigured } from "@/lib/stripe";

export const metadata = { title: "Listing" };

export default function ListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 lg:space-y-8" aria-hidden="true">
          <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-8">
            <div className="aspect-square animate-pulse rounded-2xl bg-line/60" />
            <div className="space-y-4">
              <div className="h-4 w-24 animate-pulse rounded bg-line/60" />
              <div className="h-8 w-3/4 animate-pulse rounded bg-line/60" />
              <div className="h-10 w-32 animate-pulse rounded bg-line/60" />
              <div className="h-24 animate-pulse rounded-lg bg-line/60" />
            </div>
          </div>
          <div className="max-w-3xl space-y-3">
            <div className="h-6 w-40 animate-pulse rounded bg-line/60" />
            <div className="h-4 w-full animate-pulse rounded bg-line/60" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-line/60" />
          </div>
        </div>
      }
    >
      <ListingDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ListingDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (user && readParam(query, "checkout") === "cancelled") {
    const orderId = readParam(query, "order");
    if (orderId) await cancelPendingOrder(orderId, user.id);
  }
  await releaseExpiredHolds();

  const listing = await prisma.listing.findUnique({
    where: { id },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      seller: { select: { id: true, name: true, createdAt: true, stripeOnboardingComplete: true } },
    },
  });
  if (!listing || listing.status === "removed" || (listing.status === "draft" && listing.sellerId !== user?.id)) {
    notFound();
  }

  const saved = user
    ? await prisma.savedListing.findUnique({
        where: { userId_listingId: { userId: user.id, listingId: listing.id } },
      })
    : null;
  const since = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(listing.seller.createdAt);
  const rating = await sellerRating(listing.sellerId);
  const cancelled = readParam(query, "checkout") === "cancelled";

  return (
    <article className="space-y-6 lg:space-y-8">
      {cancelled ? (
        <p className="rounded-md border border-line bg-white px-3 py-2 text-sm">Checkout canceled. The hold was released.</p>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-8">
        <Gallery images={listing.images} title={listing.title} initials={listing.initials} />
        <div className="space-y-4">
          <div>
            <p className="text-sm text-muted">{departmentLabel(listing.department)}</p>
            <h1 className="mt-1 flex flex-wrap items-baseline gap-x-2 text-2xl font-semibold tracking-tight">
              <span className="text-rose">{listing.initials}</span>
              <span>{listing.title}</span>
            </h1>
          </div>
          <BuyBox
            listingId={listing.id}
            title={listing.title}
            condition={listing.condition}
            priceCents={listing.priceCents}
            originalPriceCents={listing.originalPriceCents}
            shippingCents={listing.shippingCents}
            available={unitsAvailable(listing)}
            sellerId={listing.sellerId}
            sellerName={listing.seller.name}
            sellerSince={since}
            sellerRating={rating.average}
            sellerReviewCount={rating.count}
            signedIn={Boolean(user)}
            ownListing={user?.id === listing.sellerId}
            payable={listing.seller.stripeOnboardingComplete}
            stripeReady={stripeConfigured()}
            saved={Boolean(saved)}
            sold={listing.status === "sold" || listing.quantity === 0}
            creditCents={user?.creditCents ?? 0}
            freeShipping={(user?.freeShippingCredits ?? 0) > 0 && listing.shippingCents > 0}
          />
        </div>
      </div>
      <section className="max-w-3xl">
        <h2 className="text-lg font-semibold">About this item</h2>
        {listing.size && listing.size !== "Not applicable" ? (
          <dl className="mt-3 flex gap-6 text-sm">
            <div className="flex gap-2">
              <dt className="text-muted">Size</dt>
              <dd className="font-medium">{listing.size}</dd>
            </div>
          </dl>
        ) : null}
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{listing.description}</p>
      </section>
    </article>
  );
}
