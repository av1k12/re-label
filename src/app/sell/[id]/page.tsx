import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DeleteListingButton } from "@/components/DeleteListingButton";
import { SellForm } from "@/components/SellForm";
import { isHttpsUrl } from "@/lib/http";
import { feePercentLabel } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Edit listing" };

export default function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading listing…</p>}>
      <EditContent params={params} />
    </Suspense>
  );
}

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const user = await requireUser();
  const { id } = await params;
  const listing = await prisma.listing.findUnique({
    where: { id },
    include: { images: { orderBy: { sortOrder: "asc" } } },
  });
  if (!listing || listing.sellerId !== user.id) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Edit listing</h1>
      {listing.sourceUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white p-4 sm:p-5">
          <div>
            <p className="text-sm font-medium">Where to buy this item</p>
            <p className="text-sm text-muted">Only you can see this link.</p>
          </div>
          {isHttpsUrl(listing.sourceUrl) ? (
            <a
              href={listing.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-rose"
            >
              Open the original listing
            </a>
          ) : (
            <span className="break-all text-sm text-muted">{listing.sourceUrl}</span>
          )}
        </div>
      ) : null}
      {listing.status === "sold" || listing.quantity === 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white p-4 sm:p-5">
          <p className="text-sm">This listing has sold.</p>
          <DeleteListingButton listingId={listing.id} prominent />
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-white p-4 sm:p-5">
          <SellForm
            feeLabel={feePercentLabel()}
            listing={{
              id: listing.id,
              initials: listing.initials,
              title: listing.title,
              description: listing.description,
              department: listing.department,
              condition: listing.condition,
              size: listing.size ?? "Not applicable",
              priceCents: listing.priceCents,
              shippingCents: listing.shippingCents,
              quantity: listing.quantity,
              status: listing.status,
              images: listing.images.map((image) => ({ id: image.id, url: image.url })),
            }}
          />
        </div>
      )}
    </div>
  );
}
