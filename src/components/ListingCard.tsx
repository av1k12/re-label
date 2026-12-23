import Link from "next/link";
import { departmentLabel } from "@/lib/catalog";
import { formatMoney, percentOff } from "@/lib/money";
import { ImagePlaceholder } from "@/components/ImagePlaceholder";

export type CardListing = {
  id: string;
  title: string;
  initials: string;
  priceCents: number;
  originalPriceCents?: number | null;
  condition: string;
  size?: string | null;
  department: string;
  images: { url: string }[];
};

export function ListingCard({ listing }: { listing: CardListing }) {
  const image = listing.images[0];
  return (
    <Link
      href={`/listing/${listing.id}`}
      className="group block overflow-hidden rounded-2xl border border-line bg-white transition hover:shadow-md"
    >
      <div>
        {image ? (
          // Listing photos are stored as full URLs, including Supabase public objects.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.url} alt="" className="aspect-square w-full object-cover" />
        ) : (
          <ImagePlaceholder initials={listing.initials} title={listing.title} />
        )}
      </div>
      <div className="space-y-0.5 p-3">
        <h2 className="line-clamp-2 font-serif text-base font-medium text-foreground group-hover:text-rose">
          <span className="text-rose">{listing.initials}</span> {listing.title}
        </h2>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-lg font-semibold">{formatMoney(listing.priceCents)}</span>
          {listing.originalPriceCents && listing.originalPriceCents > listing.priceCents ? (
            <>
              <s className="text-sm text-muted">{formatMoney(listing.originalPriceCents)}</s>
              <span className="text-xs font-semibold text-rose">
                {percentOff(listing.originalPriceCents, listing.priceCents)}% off
              </span>
            </>
          ) : null}
        </p>
        <p className="text-sm text-muted">
          {listing.condition} · {departmentLabel(listing.department)}
          {listing.size && listing.size !== "Not applicable" ? ` · Size ${listing.size}` : ""}
        </p>
      </div>
    </Link>
  );
}

export function ListingGrid({ listings }: { listings: CardListing[] }) {
  return (
    <ul className="grid list-none grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
      {listings.map((listing) => (
        <li key={listing.id} className="list-none marker:content-none">
          <ListingCard listing={listing} />
        </li>
      ))}
    </ul>
  );
}
