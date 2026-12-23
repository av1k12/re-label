import Link from "next/link";
import { connection } from "next/server";
import { InitialWatchForm } from "@/components/InitialWatchForm";
import { ListingGrid } from "@/components/ListingCard";
import { releaseExpiredHolds } from "@/lib/holds";
import { prisma } from "@/lib/prisma";
import { listingFilters, resultsSummary, SORT_LABELS, type ListingSort } from "@/lib/search";
import { readParam } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { secondaryButton } from "@/lib/styles";

const PAGE_SIZE = 48;
const SORT_OPTIONS: ListingSort[] = ["newest", "price-asc", "price-desc"];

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
    sort: readParam(params, "sort"),
  });
  const requested = Number.parseInt(readParam(params, "limit") ?? "", 10);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, PAGE_SIZE), 480) : PAGE_SIZE;
  const [listings, total] = await Promise.all([
    prisma.listing.findMany({
      where: filters.where,
      include: {
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
      },
      orderBy: filters.orderBy,
      take: limit,
    }),
    prisma.listing.count({ where: filters.where }),
  ]);
  const moreParams = new URLSearchParams();
  for (const key of ["q", "initials", "department", "sort"]) {
    const value = readParam(params, key);
    if (value) moreParams.set(key, value);
  }
  moreParams.set("limit", String(limit + PAGE_SIZE));

  function sortHref(sort: ListingSort) {
    const next = new URLSearchParams();
    for (const key of ["q", "initials", "department", "limit"]) {
      const value = readParam(params, key);
      if (value) next.set(key, value);
    }
    if (sort !== "newest") next.set("sort", sort);
    const value = next.toString();
    return value ? `/?${value}` : "/";
  }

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
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h1 className="text-sm text-muted">
          {resultsSummary(total, filters.q, filters.initials, filters.department)}
        </h1>
        <nav className="flex items-center gap-1 text-sm" aria-label="Sort results">
          <span className="mr-1 text-xs font-semibold tracking-wide text-muted">Sort</span>
          {SORT_OPTIONS.map((sort) => (
            <Link
              key={sort}
              href={sortHref(sort)}
              scroll={false}
              aria-current={filters.sort === sort ? "true" : undefined}
              className={
                filters.sort === sort
                  ? "shrink-0 rounded-full bg-blush px-3 py-1.5 text-sm font-semibold text-rose"
                  : "shrink-0 rounded-full px-3 py-1.5 text-sm text-muted hover:bg-blush hover:text-foreground"
              }
            >
              {SORT_LABELS[sort]}
            </Link>
          ))}
        </nav>
      </div>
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
                {filters.initials.length >= 2 ? (
                  <>
                    Items match by the letters on them: typing a name like Emma matches anything starting with E.
                    Try just the first letter, like E for Emma, or a different department or a broader word like
                    sweatshirt.
                  </>
                ) : (
                  "Try a shorter monogram, a different department, or a broader word like sweatshirt."
                )}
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
