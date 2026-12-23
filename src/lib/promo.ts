import type { Prisma, PromoGrant } from "@prisma/client";
import { listingIsPublic } from "@/lib/initial-watches";
import { GIFT_CENTS, GIFT_LIMIT, GIFT_LISTINGS, GIFT_SALES } from "@/lib/gift-card";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
import { emailVerified } from "@/lib/verification";

// The $10 cash promo is earned only once a seller has both 5 counted
// published listings AND 2 paid sales (orders that were paid or shipped;
// refunded orders don't count). The PromoGrant row is created as pending
// under the PromoGrant table lock, and the Stripe transfer to the seller's
// Connect account runs outside the transaction; a second update marks the
// grant paid with the transfer id. If the transfer fails (e.g. the
// platform Stripe balance is short), the grant stays pending and the next
// eligibility check retries it instead of losing it. Callers must already
// hold the PromoGrant table lock so the 15-grant cap cannot be overrun
// by races.
async function grantIfEligible(tx: Prisma.TransactionClient, sellerId: string): Promise<PromoGrant | null> {
  // A pending grant was already earned; return it so the caller retries
  // its payout regardless of current eligibility.
  const existing = await tx.promoGrant.findUnique({ where: { userId: sellerId } });
  if (existing) return existing.payoutStatus === "pending" ? existing : null;

  const seller = await tx.user.findUnique({
    where: { id: sellerId },
    select: { emailVerifiedAt: true, stripeAccountId: true },
  });
  if (!seller || !emailVerified(seller)) return null;
  // No payout account yet: don't create the grant — it will be attempted
  // again once the seller finishes payout setup. (A seller with 2 paid
  // sales should always have one, but guard anyway.)
  if (!seller.stripeAccountId) return null;

  const counted = await tx.listing.count({
    where: { sellerId, promoCounted: true },
  });
  if (counted < GIFT_LISTINGS) return null;

  const sales = await tx.order.count({
    where: { listing: { sellerId }, status: { in: ["paid", "shipped"] } },
  });
  if (sales < GIFT_SALES) return null;

  const grants = await tx.promoGrant.count();
  if (grants >= GIFT_LIMIT) return null;

  return tx.promoGrant.create({
    data: { userId: sellerId, amountCents: GIFT_CENTS },
  });
}

// Pay a pending grant with a Stripe transfer to the seller's Connect
// account. The idempotency key makes a retry safe: if the transfer was
// created but the marking update below never landed, the retry gets the
// same transfer back instead of paying twice. A failure leaves the grant
// pending for the next check and is logged, never thrown.
async function payPendingGrant(grant: PromoGrant) {
  const seller = await prisma.user.findUnique({
    where: { id: grant.userId },
    select: { stripeAccountId: true },
  });
  const destination = seller?.stripeAccountId;
  if (!destination) return;
  const stripe = getStripe();
  if (!stripe) {
    console.error("promo grant payout failed: Stripe is not configured");
    return;
  }
  try {
    const transfer = await stripe.transfers.create(
      {
        amount: grant.amountCents,
        currency: "usd",
        destination,
        metadata: { promoGrantId: grant.id },
      },
      { idempotencyKey: `promo-${grant.id}` },
    );
    await prisma.promoGrant.update({
      where: { id: grant.id },
      data: { payoutStatus: "paid", stripeTransferId: transfer.id },
    });
  } catch (error) {
    console.error("promo grant payout failed:", error);
  }
}

export async function countListingForPromo(listingId: string) {
  const pending = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "PromoGrant" IN EXCLUSIVE MODE`;
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.promoCounted || !listingIsPublic(listing.status)) return null;

    // Unverified sellers earn nothing yet. Return without marking the
    // listing promoCounted so the grant can still happen once they verify
    // (the verify-email page runs this catch-up on success).
    const seller = await tx.user.findUnique({
      where: { id: listing.sellerId },
      select: { emailVerifiedAt: true },
    });
    if (!seller || !emailVerified(seller)) return null;

    await tx.listing.update({ where: { id: listing.id }, data: { promoCounted: true } });
    return grantIfEligible(tx, listing.sellerId);
  });
  if (pending) await payPendingGrant(pending);
}

// Re-check the grant after a sale completes: a seller who already has 5
// counted listings earns the $10 cash when their 2nd sale is paid.
export async function checkPromoGrant(sellerId: string) {
  const pending = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "PromoGrant" IN EXCLUSIVE MODE`;
    return grantIfEligible(tx, sellerId);
  });
  if (pending) await payPendingGrant(pending);
}

export async function promoSpotsLeft() {
  const used = await prisma.promoGrant.count();
  return Math.max(0, GIFT_LIMIT - used);
}
