"use client";

import { useActionState } from "react";
import Link from "next/link";
import { startCheckout, type CheckoutState } from "@/lib/actions/commerce";
import { openSellerThread } from "@/lib/actions/messages";
import { toggleSaved } from "@/lib/actions/listings";
import { Stars } from "@/components/Stars";
import { formatMoney } from "@/lib/money";
import { primaryButton, secondaryButton } from "@/lib/styles";

const initialState: CheckoutState = { error: null };

export function BuyBox({
  listingId,
  title,
  condition,
  priceCents,
  shippingCents,
  available,
  sellerId,
  sellerName,
  sellerSince,
  sellerRating,
  sellerReviewCount,
  signedIn,
  ownListing,
  payable,
  stripeReady,
  saved,
  sold,
}: {
  listingId: string;
  title: string;
  condition: string;
  priceCents: number;
  shippingCents: number;
  available: number;
  sellerId: string;
  sellerName: string;
  sellerSince: string;
  sellerRating: number | null;
  sellerReviewCount: number;
  signedIn: boolean;
  ownListing: boolean;
  payable: boolean;
  stripeReady: boolean;
  saved: boolean;
  sold: boolean;
}) {
  const [state, action, pending] = useActionState(startCheckout, initialState);
  const total = priceCents + shippingCents;

  return (
    <aside className="h-fit rounded-lg border border-line bg-white p-5">
      <p className="text-3xl font-semibold">{formatMoney(priceCents)}</p>
      <p className="mt-1 text-sm text-muted">
        {shippingCents === 0 ? "Free shipping" : `${formatMoney(shippingCents)} shipping`}
        {" · "}
        {formatMoney(total)} total
      </p>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Condition</dt>
          <dd>{condition}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Available</dt>
          <dd>{sold ? "Sold" : available}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Seller</dt>
          <dd className="text-right">
            <Link href={`/seller/${sellerId}`} className="font-medium hover:text-rose">
              {sellerName}
            </Link>
            <span className="mt-1 block">
              <Stars average={sellerRating} count={sellerReviewCount} />
            </span>
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Member since</dt>
          <dd>{sellerSince}</dd>
        </div>
      </dl>

      <div className="mt-5 space-y-2">
        {ownListing ? (
          <Link href={`/sell/${listingId}`} className={`${secondaryButton} w-full`}>
            Edit listing
          </Link>
        ) : sold ? (
          <button type="button" disabled className={`${primaryButton} w-full`}>
            Sold
          </button>
        ) : !payable ? (
          <p className="text-sm text-muted">
            This seller hasn&apos;t finished payout setup, so this listing can&apos;t be purchased yet.
          </p>
        ) : !stripeReady ? (
          <p className="text-sm text-muted">Card checkout is waiting on a Stripe secret key.</p>
        ) : available < 1 ? (
          <p className="text-sm text-muted">Someone is checking out the last one. Check back shortly.</p>
        ) : !signedIn ? (
          <Link href={`/signin?callbackUrl=/listing/${listingId}`} className={`${primaryButton} w-full`}>
            Buy now
          </Link>
        ) : (
          <form action={action}>
            <input type="hidden" name="listingId" value={listingId} />
            {state.error ? <p className="mb-2 text-sm text-danger">{state.error}</p> : null}
            <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
              {pending ? "Starting checkout…" : "Buy now"}
            </button>
          </form>
        )}

        {!ownListing ? (
          signedIn ? (
            <form action={openSellerThread}>
              <input type="hidden" name="listingId" value={listingId} />
              <button type="submit" className={`${secondaryButton} w-full`}>
                Message seller
              </button>
            </form>
          ) : (
            <Link href={`/signin?callbackUrl=/listing/${listingId}`} className={`${secondaryButton} w-full`}>
              Message seller
            </Link>
          )
        ) : null}

        {signedIn && !ownListing ? (
          <form action={toggleSaved}>
            <input type="hidden" name="listingId" value={listingId} />
            <button type="submit" className={`${secondaryButton} w-full`}>
              {saved ? "Saved" : "Save"}
            </button>
          </form>
        ) : null}
      </div>
      <p className="sr-only">{title}</p>
    </aside>
  );
}
