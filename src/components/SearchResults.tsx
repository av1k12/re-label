import Link from "next/link";
import { connection } from "next/server";
import { InitialWatchForm } from "@/components/InitialWatchForm";
import { ListingGrid } from "@/components/ListingCard";
import { releaseExpiredHolds } from "@/lib/holds";
import { prisma } from "@/lib/prisma";
import { listingFilters, resultsSummary } from "@/lib/search";
import { readParam } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { secondaryButton } from "@/lib/styles";

const PAGE_SIZE = 48;

export async function SearchResults({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await releaseExpiredHolds();
  const params = await searchParams;
  const filters = listingFilters({
    q: readParam(params, "q"),
    initials: readParam(params, "initials"),
    department: readParam(params, "department"),
  });
  const requested = Number.parseInt(readParam(params, "limit") ?? "", 10);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, PAGE_SIZE), 480) : PAGE_SIZE;
  const [listings, total] = await Promise.all([
    prisma.listing.findMany({
      where: filters.where,
      include: {
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.listing.count({ where: filters.where }),
  ]);
  const moreParams = new URLSearchParams();
  for (const key of ["q", "initials", "department"]) {
    const value = readParam(params, key);
    if (value) moreParams.set(key, value);
  }
  moreParams.set("limit", String(limit + PAGE_SIZE));

  const initialsReady = filters.initials.length >= 2;
  let offerWatch = false;
  if (listings.length === 0 && initialsReady) {
    if (filters.q || filters.department) {
      const initialsOnly = listingFilters({ initials: filters.initials });
      const count = await prisma.listing.count({ where: initialsOnly.where });
      offerWatch = count === 0;
    } else {
      offerWatch = true;
    }
  }
  const viewer = offerWatch ? await currentUser() : null;

  return (
    <section className="space-y-4">
      <h1 className="text-sm text-muted">
        {resultsSummary(total, filters.q, filters.initials, filters.department)}
      </h1>
      {listings.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-white px-6 py-16 text-center">
          {offerWatch ? (
            <InitialWatchForm
              initials={filters.initials}
              signedIn={Boolean(viewer)}
              callbackPath={`/?initials=${encodeURIComponent(filters.initials)}`}
            />
          ) : (
            <>
              <p className="text-lg font-semibold">No listings match</p>
              <p className="mt-2 text-sm text-muted">
                Try a shorter monogram, a different department, or a broader word like sweatshirt.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          <ListingGrid listings={listings} />
          {listings.length < total ? (
            <div className="flex justify-center pt-2">
              <Link href={`/?${moreParams.toString()}`} scroll={false} className={secondaryButton}>
                Show more
              </Link>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
