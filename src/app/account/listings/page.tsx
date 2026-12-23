import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DeleteListingButton } from "@/components/DeleteListingButton";
import { departmentLabel } from "@/lib/catalog";
import { isHttpsUrl, readParam } from "@/lib/http";
import { formatMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Your listings" };

export default function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading listings…</p>}>
      <ListingsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ListingsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const user = await requireUser();
  const params = await searchParams;
  const error = readParam(params, "error");
  const listings = await prisma.listing.findMany({
    where: { sellerId: user.id, status: { not: "removed" } },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Your listings</h1>
        <Link href="/sell" className="text-sm font-semibold text-rose">
          New listing
        </Link>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {listings.length === 0 ? (
        <p className="text-sm text-muted">You have no listings yet.</p>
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
              <div className="flex items-center gap-4">
                {listing.sourceUrl ? (
                  isHttpsUrl(listing.sourceUrl) ? (
                    <a
                      href={listing.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-rose"
                    >
                      Buy this item
                    </a>
                  ) : (
                    <span className="break-all text-sm text-muted">{listing.sourceUrl}</span>
                  )
                ) : null}
                <Link href={`/sell/${listing.id}`} className="text-sm font-semibold text-rose">
                  Edit
                </Link>
                <DeleteListingButton listingId={listing.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
