import { prisma } from "@/lib/prisma";

export const HOLD_MS = 31 * 60 * 1000;

export function unitsAvailable(listing: { quantity: number; held: number }) {
  return Math.max(0, listing.quantity - listing.held);
}

export function deriveListingStatus(quantity: number, held: number, draft = false) {
  if (draft) return "draft";
  if (quantity <= 0) return "sold";
  if (held > 0 && held >= quantity) return "reserved";
  return "active";
}

export async function releaseExpiredHolds() {
  const expired = await prisma.order.findMany({
    where: { status: "pending", expiresAt: { lt: new Date() } },
    select: { id: true },
  });
  for (const order of expired) {
    await releaseOrderHold(order.id);
  }
}

export async function releaseOrderHold(orderId: string) {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing || existing.status !== "pending") return;

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ${existing.listingId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order || order.status !== "pending") return;
    const listing = await tx.listing.findUnique({ where: { id: order.listingId } });
    if (!listing) return;

    const held = Math.max(0, listing.held - 1);
    const status = deriveListingStatus(listing.quantity, held, listing.status === "draft");
    if (order.creditCents > 0) {
      await tx.user.update({
        where: { id: order.buyerId },
        data: { creditCents: { increment: order.creditCents } },
      });
    }
    if (order.freeShippingUsed) {
      await tx.user.update({
        where: { id: order.buyerId },
        data: { freeShippingCredits: { increment: 1 } },
      });
    }
    await tx.order.update({ where: { id: order.id }, data: { status: "expired" } });
    await tx.listing.update({
      where: { id: listing.id },
      data: {
        held,
        status,
        reservedUntil: status === "reserved" ? listing.reservedUntil : null,
      },
    });
  });
}

export async function cancelPendingOrder(orderId: string, buyerId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.buyerId !== buyerId || order.status !== "pending") return;
  await releaseOrderHold(order.id);
}
