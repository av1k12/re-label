import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { addressFromStripe, type ShippingAddress } from "@/lib/address";
import { deriveListingStatus } from "@/lib/holds";
import { prisma } from "@/lib/prisma";
import { getStripe } from "@/lib/stripe";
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

    const expected = order.amountCents + order.shippingCents;
    if (input.amountTotal !== null && input.amountTotal !== expected) {
      throw new Error("Paid amount did not match the order.");
    }

    const listing = await tx.listing.findUnique({ where: { id: order.listingId } });
    if (!listing) return;

    const quantity = Math.max(0, listing.quantity - 1);
    const held = order.status === "pending" ? Math.max(0, listing.held - 1) : listing.held;
    const status = deriveListingStatus(quantity, held);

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
  refreshOrderViews(existing.listingId);
}

export async function markOrderRefunded(orderId: string) {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing || existing.status === "refunded" || existing.status === "expired") return;

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ${existing.listingId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order || order.status === "refunded") return;
    const listing = await tx.listing.findUnique({ where: { id: order.listingId } });
    if (!listing) return;

    const restore = order.status === "paid";
    const quantity = restore ? listing.quantity + 1 : listing.quantity;
    const status = deriveListingStatus(quantity, listing.held, listing.status === "draft");

    await tx.order.update({ where: { id: order.id }, data: { status: "refunded" } });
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
  const orderId = session.metadata?.orderId;
  if (!orderId || session.payment_status !== "paid") return;
  const paymentIntentId =
    typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
  await markOrderPaid(orderId, {
    paymentIntentId,
    checkoutSessionId: session.id,
    amountTotal: session.amount_total,
    address: addressFromStripe(session),
  });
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
    const orderId = session.metadata?.orderId;
    if (!orderId) return;
    const { releaseOrderHold } = await import("@/lib/holds");
    await releaseOrderHold(orderId);
    return;
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const paymentIntentId =
      typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    if (!paymentIntentId) return;
    const order = await prisma.order.findUnique({ where: { stripePaymentIntentId: paymentIntentId } });
    if (!order) return;
    await markOrderRefunded(order.id);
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
}
