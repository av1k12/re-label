import { initialsMatchValues } from "@/lib/initials";
import { getOrigin } from "@/lib/http";
import { sendEmail } from "@/lib/email";
import { formatMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";

const PUBLIC_STATUSES = new Set(["active", "reserved"]);

function isUniqueConstraint(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export function listingIsPublic(status: string) {
  return PUBLIC_STATUSES.has(status);
}

export async function notifyInitialWatches(listing: {
  id: string;
  initials: string;
  title: string;
  priceCents: number;
  sellerEmail: string;
}) {
  try {
    const sellerEmail = listing.sellerEmail.trim().toLowerCase();
    const watches = await prisma.initialWatch.findMany({
      where: { initials: { in: initialsMatchValues(listing.initials) } },
    });
    if (watches.length === 0) return;

    const alreadySent = await prisma.initialWatchSend.findMany({
      where: { listingId: listing.id, watchId: { in: watches.map((watch) => watch.id) } },
      select: { watchId: true },
    });
    const sentWatchIds = new Set(alreadySent.map((send) => send.watchId));
    const origin = await getOrigin();

    for (const watch of watches) {
      if (watch.email === sellerEmail || sentWatchIds.has(watch.id)) continue;

      try {
        const sent = await sendEmail({
          to: watch.email,
          subject: `${watch.initials} is on Re-Label`,
          text: [
            `${listing.title} is listed for ${formatMoney(listing.priceCents)}.`,
            `${origin}/listing/${listing.id}`,
            "",
            `You asked to hear when ${watch.initials} showed up.`,
            `Stop these emails: ${origin}/alerts/unsubscribe?token=${watch.token}`,
          ].join("\n"),
        });
        if (!sent) continue;
        await prisma.initialWatchSend.create({
          data: { watchId: watch.id, listingId: listing.id },
        });
      } catch (error) {
        if (!isUniqueConstraint(error)) console.error("Initials alert failed", error);
      }
    }
  } catch (error) {
    console.error("Initials alert failed", error);
  }
}
