import { Suspense } from "react";
import { SearchResults } from "@/components/SearchResults";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading listings…</p>}>
      <SearchResults searchParams={searchParams} />
    </Suspense>
  );
}
