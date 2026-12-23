import type { Prisma } from "@prisma/client";
import { listingIsPublic } from "@/lib/initial-watches";
import { GIFT_CENTS, GIFT_LIMIT, GIFT_LISTINGS, GIFT_SALES } from "@/lib/gift-card";
import { prisma } from "@/lib/prisma";
import { emailVerified } from "@/lib/verification";

// The $10 gift card is earned only once a seller has both 5 counted
// published listings AND 2 paid sales (orders that were paid or shipped;
// refunded orders don't count). Callers must already hold the PromoGrant
// table lock so the 15-grant cap cannot be overrun by races.
async function grantIfEligible(tx: Prisma.TransactionClient, sellerId: string) {
  const seller = await tx.user.findUnique({
    where: { id: sellerId },
    select: { emailVerifiedAt: true },
  });
  if (!seller || !emailVerified(seller)) return;

  const counted = await tx.listing.count({
    where: { sellerId, promoCounted: true },
  });
  if (counted < GIFT_LISTINGS) return;

  const sales = await tx.order.count({
    where: { listing: { sellerId }, status: { in: ["paid", "shipped"] } },
  });
  if (sales < GIFT_SALES) return;

  const already = await tx.promoGrant.findUnique({ where: { userId: sellerId } });
  if (already) return;
  const grants = await tx.promoGrant.count();
  if (grants >= GIFT_LIMIT) return;

  await tx.promoGrant.create({
    data: { userId: sellerId, amountCents: GIFT_CENTS },
  });
  await tx.user.update({
    where: { id: sellerId },
    data: { creditCents: { increment: GIFT_CENTS } },
  });
}

export async function countListingForPromo(listingId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "PromoGrant" IN EXCLUSIVE MODE`;
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.promoCounted || !listingIsPublic(listing.status)) return;

    // Unverified sellers earn nothing yet. Return without marking the
    // listing promoCounted so the grant can still happen once they verify
    // (the verify-email page runs this catch-up on success).
    const seller = await tx.user.findUnique({
      where: { id: listing.sellerId },
      select: { emailVerifiedAt: true },
    });
    if (!seller || !emailVerified(seller)) return;

    await tx.listing.update({ where: { id: listing.id }, data: { promoCounted: true } });
    await grantIfEligible(tx, listing.sellerId);
  });
}

// Re-check the grant after a sale completes: a seller who already has 5
// counted listings earns the gift card when their 2nd sale is paid.
export async function checkPromoGrant(sellerId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "PromoGrant" IN EXCLUSIVE MODE`;
    await grantIfEligible(tx, sellerId);
  });
}

export async function promoSpotsLeft() {
  const used = await prisma.promoGrant.count();
  return Math.max(0, GIFT_LIMIT - used);
}
