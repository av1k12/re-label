import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { addressFromStripe, type ShippingAddress } from "@/lib/address";
import { chargeSplit } from "@/lib/gift-card";
import { deriveListingStatus } from "@/lib/holds";
import { prisma } from "@/lib/prisma";
import { checkPromoGrant } from "@/lib/promo";
import { getStripe } from "@/lib/stripe";
import { emailVerified } from "@/lib/verification";
import type Stripe from "stripe";

function refreshOrderViews(listingId: string) {
  try {
    revalidatePath("/account/sales");
    revalidatePath("/account/orders");
    revalidatePath("/account");
    revalidatePath(`/listing/${listingId}`);
    revalidatePath("/");
  } catch {
    // Opening Purchases or Sales already reads the updated rows.
  }
}

export async function markOrderPaid(
  orderId: string,
  input: {
    paymentIntentId: string | null;
    checkoutSessionId: string | null;
    amountTotal: number | null;
    address: ShippingAddress | null;
  },
) {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing || (existing.status !== "pending" && existing.status !== "expired")) return;

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ${existing.listingId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order || (order.status !== "pending" && order.status !== "expired")) return;

    const expected = order.amountCents + order.shippingCents - order.creditCents;
    if (input.amountTotal !== null && input.amountTotal !== expected) {
      throw new Error("Paid amount did not match the order.");
    }

    const listing = await tx.listing.findUnique({ where: { id: order.listingId } });
    if (!listing) return;

    // Never fulfill a sold-out item: if the last unit went to another
    // buyer while this order's hold expired, leave the order unpaid so
    // the payment can be refunded instead of charging for an item that
    // no longer exists.
    if (listing.quantity <= 0) return;

    const quantity = listing.quantity - 1;
    const held = order.status === "pending" ? Math.max(0, listing.held - 1) : listing.held;
    const status = deriveListingStatus(quantity, held);
    if (order.status === "expired" && order.creditCents > 0) {
      await tx.user.update({
        where: { id: order.buyerId },
        data: { creditCents: { decrement: order.creditCents } },
      });
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: "paid",
        stripePaymentIntentId: input.paymentIntentId ?? undefined,
        stripeCheckoutSessionId: input.checkoutSessionId ?? order.stripeCheckoutSessionId,
        shippingAddress:
          input.address === null ? undefined : (input.address as Prisma.InputJsonValue),
      },
    });
    const referral = await tx.referral.findUnique({
      where: { referredUserId: order.buyerId },
    });
    // Only complete the referral (and grant the referrer's free-shipping
    // credit) once the buyer's email is verified. An unverified buyer
    // leaves the referral pending so it can complete on a later
    // verified purchase instead of being spent on an unverified one.
    if (referral && referral.status === "pending") {
      const buyer = await tx.user.findUnique({
        where: { id: order.buyerId },
        select: { emailVerifiedAt: true },
      });
      if (buyer && emailVerified(buyer)) {
        await tx.referral.update({ where: { id: referral.id }, data: { status: "completed" } });
        await tx.user.update({
          where: { id: referral.referrerId },
          data: { freeShippingCredits: { increment: 1 } },
        });
      }
    }
    await tx.listing.update({
      where: { id: listing.id },
      data: {
        quantity,
        held,
        status,
        reservedUntil: status === "reserved" ? listing.reservedUntil : null,
      },
    });
  });
  // A completed sale can finish the promo (5 listings + 2 sales): re-check
  // the seller's eligibility now that this order is paid. A failure here
  // must never undo the payment — the grant can be earned on the next
  // sale or listing instead.
  const paidOrder = await prisma.order.findUnique({
    where: { id: orderId },
    select: { status: true, listingId: true },
  });
  if (paidOrder?.status === "paid") {
    const paidListing = await prisma.listing.findUnique({
      where: { id: paidOrder.listingId },
      select: { sellerId: true },
    });
    if (paidListing) {
      try {
        await checkPromoGrant(paidListing.sellerId);
      } catch (error) {
        console.error("promo grant check failed:", error);
      }
    }
  }
  refreshOrderViews(existing.listingId);
}

export async function paySellerCreditShortfall(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { listing: { include: { seller: true } } },
  });
  if (!order || order.status !== "paid" || order.creditTransferId) return;
  const split = chargeSplit(order.amountCents, order.shippingCents, order.feeCents, order.creditCents);
  if (split.platformTransfer <= 0) return;
  const destination = order.listing.seller.stripeAccountId;
  const stripe = getStripe();
  if (!stripe || !destination) throw new Error("This seller can't take the gift card payout yet.");

  const transfer = await stripe.transfers.create(
    {
      amount: split.platformTransfer,
      currency: "usd",
      destination,
      metadata: { orderId: order.id },
    },
    { idempotencyKey: `gift-${order.id}` },
  );
  await prisma.order.update({
    where: { id: order.id },
    data: { creditTransferId: transfer.id },
  });
}

export async function markOrderRefunded(orderId: string) {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing || existing.status === "refunded" || existing.status === "expired") return;

  // Retry-safe refund ordering: the Stripe transfer reversal runs first
  // and is idempotent (key `gift-reversal-${orderId}`), so if the DB
  // transaction below throws, the caller can safely retry — the retry
  // re-issues the same reversal instead of reversing twice, and the
  // transaction re-checks the order status under a row lock before
  // touching quantity or credits. A concurrent double-refund therefore
  // cannot double-restore anything: the second transaction sees the
  // order already "refunded" and returns without changes.
  if (existing.creditTransferId) {
    const stripe = getStripe();
    if (!stripe) throw new Error("Stripe is not configured");
    await stripe.transfers.createReversal(
      existing.creditTransferId,
      {},
      { idempotencyKey: `gift-reversal-${orderId}` },
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ${existing.listingId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order || order.status === "refunded") return;
    if (order.status !== "paid" && order.status !== "shipped") return;
    const listing = await tx.listing.findUnique({ where: { id: order.listingId } });
    if (!listing) return;

    const restore = order.status === "paid";
    const quantity = restore ? listing.quantity + 1 : listing.quantity;
    const status = deriveListingStatus(quantity, listing.held, listing.status === "draft");

    await tx.order.update({ where: { id: order.id }, data: { status: "refunded" } });
    if (order.freeShippingUsed) {
      await tx.user.update({
        where: { id: order.buyerId },
        data: { freeShippingCredits: { increment: 1 } },
      });
    }
    if ((order.status === "paid" || order.status === "shipped") && order.creditCents > 0) {
      await tx.user.update({
        where: { id: order.buyerId },
        data: { creditCents: { increment: order.creditCents } },
      });
    }
    await tx.listing.update({
      where: { id: listing.id },
      data: {
        quantity,
        status,
        reservedUntil: status === "reserved" ? listing.reservedUntil : null,
      },
    });
  });
}

export async function fulfillCheckoutSession(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return;
  const paymentIntentId =
    typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
  const address = addressFromStripe(session);

  // Cart sessions carry several orders: metadata.orderIds is a
  // comma-separated list. The session amount_total is the sum across
  // those orders (each order's buyer total is amount + shipping - credit),
  // so validate it against the sum of the expected per-order totals and
  // pass each order's own total to markOrderPaid for its per-order check.
  const orderIds = session.metadata?.orderIds
    ?.split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (orderIds && orderIds.length > 0) {
    const orders = await prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, amountCents: true, shippingCents: true, creditCents: true },
    });
    if (orders.length !== orderIds.length) {
      throw new Error("Checkout session references an unknown order.");
    }
    const expectedTotal = orders.reduce(
      (sum, order) => sum + order.amountCents + order.shippingCents - order.creditCents,
      0,
    );
    if (session.amount_total === null || session.amount_total !== expectedTotal) {
      throw new Error("Paid amount did not match the orders.");
    }
    for (const [index, orderId] of orderIds.entries()) {
      const order = orders.find((row) => row.id === orderId);
      if (!order) throw new Error("Checkout session references an unknown order.");
      // Order.stripePaymentIntentId is @unique and a cart session shares
      // one payment intent across orders, so only the first order records
      // it; stamping it on every order would fail with a unique violation
      // and leave the later orders unfulfilled.
      await markOrderPaid(orderId, {
        paymentIntentId: index === 0 ? paymentIntentId : null,
        checkoutSessionId: session.id,
        amountTotal: order.amountCents + order.shippingCents - order.creditCents,
        address,
      });
      await paySellerCreditShortfall(orderId);
    }
    return;
  }

  const orderId = session.metadata?.orderId;
  if (!orderId) return;
  await markOrderPaid(orderId, {
    paymentIntentId,
    checkoutSessionId: session.id,
    amountTotal: session.amount_total,
    address,
  });
  await paySellerCreditShortfall(orderId);
}

export async function handleStripeEvent(event: Stripe.Event) {
  const stripe = getStripe();
  if (!stripe) return;

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    await fulfillCheckoutSession(session);
    return;
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    const { releaseOrderHold } = await import("@/lib/holds");
    // Cart sessions carry several orders in metadata.orderIds; a single
    // checkout carries one order in metadata.orderId.
    const orderIds = session.metadata?.orderIds
      ?.split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (orderIds && orderIds.length > 0) {
      for (const orderId of orderIds) await releaseOrderHold(orderId);
      return;
    }
    const orderId = session.metadata?.orderId;
    if (!orderId) return;
    await releaseOrderHold(orderId);
    return;
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    // A partial refund must not mark the order refunded: the buyer still
    // has a (partly) paid order. Only a full refund refunds the orders.
    if (charge.amount_refunded < charge.amount) return;
    const paymentIntentId =
      typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    if (!paymentIntentId) return;
    const order = await prisma.order.findUnique({ where: { stripePaymentIntentId: paymentIntentId } });
    if (!order) return;
    // A cart session shares one payment intent across several orders, but
    // only the first order records it (the column is @unique). Every order
    // in the session shares its stripeCheckoutSessionId, so refund all of
    // them; a single-order checkout has no siblings and refunds just itself.
    const orders = order.stripeCheckoutSessionId
      ? await prisma.order.findMany({
          where: { stripeCheckoutSessionId: order.stripeCheckoutSessionId },
          select: { id: true },
        })
      : [{ id: order.id }];
    for (const sibling of orders) {
      await markOrderRefunded(sibling.id);
    }
  }
}

export async function syncCheckoutSession(sessionId: string, buyerId?: string) {
  const stripe = getStripe();
  if (!stripe) return;
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const orderId = session.metadata?.orderId;
    if (buyerId && orderId) {
      const order = await prisma.order.findUnique({ where: { id: orderId }, select: { buyerId: true } });
      if (!order || order.buyerId !== buyerId) return;
    }
    // Cart sessions carry orderIds instead of orderId; the buyer check
    // above must apply to them too, or anyone could sync (fulfill) another
    // buyer's cart session by guessing its id.
    if (buyerId) {
      const orderIds = session.metadata?.orderIds
        ?.split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      if (orderIds && orderIds.length > 0) {
        const own = await prisma.order.findFirst({
          where: { id: { in: orderIds }, buyerId },
          select: { id: true },
        });
        if (!own) return;
      }
    }
    await fulfillCheckoutSession(session);
  } catch (error) {
    console.error(error);
  }
}

async function syncStoredSessions(where: Prisma.OrderWhereInput) {
  const orders = await prisma.order.findMany({
    where: {
      AND: [where, { status: { in: ["pending", "expired"] }, stripeCheckoutSessionId: { not: null } }],
    },
    select: { stripeCheckoutSessionId: true },
  });
  for (const order of orders) {
    if (order.stripeCheckoutSessionId) await syncCheckoutSession(order.stripeCheckoutSessionId);
  }
}

export async function syncBuyerOrders(buyerId: string) {
  await syncStoredSessions({ buyerId });
}

export async function syncSellerOrders(sellerId: string) {
  await syncStoredSessions({ listing: { sellerId } });
  const owed = await prisma.order.findMany({
    where: {
      status: { in: ["paid", "shipped"] },
      creditTransferId: null,
      creditCents: { gt: 0 },
      listing: { sellerId },
    },
    select: { id: true, amountCents: true, shippingCents: true, feeCents: true, creditCents: true },
  });
  for (const order of owed) {
    const split = chargeSplit(order.amountCents, order.shippingCents, order.feeCents, order.creditCents);
    if (split.platformTransfer <= 0) continue;
    try {
      await paySellerCreditShortfall(order.id);
    } catch (error) {
      console.error(error);
    }
  }
}
