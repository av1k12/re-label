import { Suspense } from "react";
import { SearchResults } from "@/components/SearchResults";

// The results depend on the search params, so the page is always rendered
// for the request instead of serving a prerendered unfiltered catalogue.
export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  // Keying the boundary by the search params remounts it on every filter
  // change, so a navigation shows the skeleton instead of the previous
  // (unfiltered) results while the new results stream in.
  const key = Object.keys(params)
    .sort()
    .map((name) => `${name}=${JSON.stringify(params[name])}`)
    .join("&");
  return (
    <Suspense key={key} fallback={<ListingsSkeleton />}>
      <SearchResults searchParams={searchParams} />
    </Suspense>
  );
}

function ListingsSkeleton() {
  return (
    <section className="space-y-4" aria-label="Loading listings">
      <div className="h-4 w-48 animate-pulse rounded bg-gray-200" />
      <ul className="grid list-none grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <li key={index} className="list-none marker:content-none">
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <div className="aspect-square animate-pulse bg-gray-200" />
              <div className="space-y-2 p-3">
                <div className="h-4 w-3/4 animate-pulse rounded bg-gray-200" />
                <div className="h-5 w-1/3 animate-pulse rounded bg-gray-200" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-gray-200" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
