import { listingIsPublic } from "@/lib/initial-watches";
import { GIFT_CENTS, GIFT_LIMIT, GIFT_LISTINGS } from "@/lib/gift-card";
import { prisma } from "@/lib/prisma";
import { emailVerified } from "@/lib/verification";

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
    const counted = await tx.listing.count({
      where: { sellerId: listing.sellerId, promoCounted: true },
    });
    if (counted < GIFT_LISTINGS) return;

    const already = await tx.promoGrant.findUnique({ where: { userId: listing.sellerId } });
    if (already) return;
    const grants = await tx.promoGrant.count();
    if (grants >= GIFT_LIMIT) return;

    await tx.promoGrant.create({
      data: { userId: listing.sellerId, amountCents: GIFT_CENTS },
    });
    await tx.user.update({
      where: { id: listing.sellerId },
      data: { creditCents: { increment: GIFT_CENTS } },
    });
  });
}

export async function promoSpotsLeft() {
  const used = await prisma.promoGrant.count();
  return Math.max(0, GIFT_LIMIT - used);
}
