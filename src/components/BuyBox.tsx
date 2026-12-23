"use client";

import { useActionState } from "react";
import Link from "next/link";
import { startCheckout, type CheckoutState } from "@/lib/actions/commerce";
import { openSellerThread } from "@/lib/actions/messages";
import { toggleSaved } from "@/lib/actions/listings";
import { AddToCartButton } from "@/components/AddToCartButton";
import { Stars } from "@/components/Stars";
import { creditToApply } from "@/lib/gift-card";
import { formatMoney, percentOff } from "@/lib/money";
import { primaryButton, secondaryButton } from "@/lib/styles";

const initialState: CheckoutState = { error: null };

export function BuyBox({
  listingId,
  title,
  condition,
  priceCents,
  originalPriceCents = null,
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
  creditCents = 0,
  freeShipping = false,
}: {
  originalPriceCents?: number | null;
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
  creditCents?: number;
  freeShipping?: boolean;
}) {
  const [state, action, pending] = useActionState(startCheckout, initialState);
  const chargeShipping = freeShipping ? 0 : shippingCents;
  const total = priceCents + chargeShipping;
  const gift = creditToApply(creditCents, total);
  const due = total - gift;

  return (
    <aside className="h-fit rounded-lg border border-line bg-white p-5">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-3xl font-semibold">{formatMoney(priceCents)}</span>
        {originalPriceCents && originalPriceCents > priceCents ? (
          <>
            <s className="text-lg text-muted">{formatMoney(originalPriceCents)}</s>
            <span className="text-sm font-semibold text-rose">{percentOff(originalPriceCents, priceCents)}% off</span>
          </>
        ) : null}
      </p>
      <p className="mt-1 text-sm text-muted">
        {shippingCents === 0 ? "Free shipping" : freeShipping ? "Free shipping applied" : `${formatMoney(shippingCents)} shipping`}
        {" · "}
        {formatMoney(total)} total
      </p>
      {gift > 0 ? (
        <p className="mt-1 text-sm">
          Gift card −{formatMoney(gift)} · You pay {formatMoney(due)}
        </p>
      ) : null}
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
          <form action={action} className="space-y-2">
            <input type="hidden" name="listingId" value={listingId} />
            {due === 0 ? (
              <div className="space-y-2">
                <p className="text-sm text-muted">Your gift card covers this order. Where should it ship?</p>
                <input name="shipName" placeholder="Name" required className="h-11 w-full rounded-md border border-line px-3 text-base md:text-sm" />
                <input name="line1" placeholder="Street address" required className="h-11 w-full rounded-md border border-line px-3 text-base md:text-sm" />
                <input name="line2" placeholder="Apt, suite (optional)" className="h-11 w-full rounded-md border border-line px-3 text-base md:text-sm" />
                <input name="city" placeholder="City" required className="h-11 w-full rounded-md border border-line px-3 text-base md:text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <input name="state" placeholder="State" required maxLength={2} className="h-11 w-full rounded-md border border-line px-3 text-base uppercase md:text-sm" />
                  <input name="postalCode" placeholder="ZIP" required className="h-11 w-full rounded-md border border-line px-3 text-base md:text-sm" />
                </div>
              </div>
            ) : null}
            {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
            <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
              {pending ? "Starting checkout…" : due === 0 ? "Buy with gift card" : "Buy now"}
            </button>
          </form>
        )}

        {!ownListing && !sold && available >= 1 ? (
          signedIn ? (
            <AddToCartButton listingId={listingId} />
          ) : (
            <Link href={`/signin?callbackUrl=/listing/${listingId}`} className={`${secondaryButton} w-full`}>
              Add to Cart
            </Link>
          )
        ) : null}

        {!ownListing && !sold && !freeShipping && shippingCents > 0 ? (
          <p className="rounded-md bg-blush px-3 py-2 text-center text-sm">
            Refer a friend and your shipping is free.{" "}
            <Link href={signedIn ? "/account#invite" : "/signup"} className="font-semibold text-rose">
              {signedIn ? "Get your invite link" : "Join to get your link"}
            </Link>
          </p>
        ) : null}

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
