"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { createOnboardingLink } from "@/lib/connect";
import { HOLD_MS, deriveListingStatus, releaseExpiredHolds, releaseOrderHold, unitsAvailable } from "@/lib/holds";
import { getOrigin, isRedirectError } from "@/lib/http";
import { platformFeeCents } from "@/lib/money";
import { markOrderRefunded } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { getStripe, stripeConfigured, stripeMessage } from "@/lib/stripe";

export type CheckoutState = { error: string | null };

export async function startCheckout(_state: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const user = await requireUser();
  const listingId = String(formData.get("listingId") ?? "");
  const stripe = getStripe();
  if (!stripe || !stripeConfigured()) {
    return { error: "Card checkout needs a Stripe secret key in the environment." };
  }

  await releaseExpiredHolds();

  let orderId = "";
  let sessionId = "";
  try {
    const order = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ${listingId} FOR UPDATE`;
      const listing = await tx.listing.findUnique({
        where: { id: listingId },
        include: { seller: true },
      });
      if (!listing || (listing.status !== "active" && listing.status !== "reserved")) {
        throw new Error("This item is not available.");
      }
      if (listing.sellerId === user.id) throw new Error("You can't buy your own listing.");
      if (!listing.seller.stripeOnboardingComplete || !listing.seller.stripeAccountId) {
        throw new Error("This seller hasn't finished payout setup.");
      }
      if (unitsAvailable(listing) < 1) {
        throw new Error("Someone else is checking out the last one. Try again shortly.");
      }

      const held = listing.held + 1;
      const status = deriveListingStatus(listing.quantity, held);
      const expiresAt = new Date(Date.now() + HOLD_MS);
      await tx.listing.update({
        where: { id: listing.id },
        data: {
          held,
          status,
          reservedUntil: status === "reserved" ? expiresAt : listing.reservedUntil,
        },
      });
      return tx.order.create({
        data: {
          buyerId: user.id,
          listingId: listing.id,
          amountCents: listing.priceCents,
          shippingCents: listing.shippingCents,
          feeCents: platformFeeCents(listing.priceCents),
          status: "pending",
          expiresAt,
        },
      });
    });
    orderId = order.id;

    const listing = await prisma.listing.findUnique({
      where: { id: listingId },
      include: { seller: true },
    });
    if (!listing?.seller.stripeAccountId) throw new Error("This seller can't take payment yet.");

    const origin = await getOrigin();
    const lineItems: {
      quantity: number;
      price_data: {
        currency: "usd";
        unit_amount: number;
        product_data: { name: string };
      };
    }[] = [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: order.amountCents,
          product_data: { name: listing.title },
        },
      },
    ];
    if (order.shippingCents > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: order.shippingCents,
          product_data: { name: "Shipping" },
        },
      });
    }

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: user.email,
        client_reference_id: order.id,
        line_items: lineItems,
        shipping_address_collection: { allowed_countries: ["US"] },
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
        success_url: `${origin}/account/orders?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/listing/${listing.id}?checkout=cancelled&order=${order.id}`,
        metadata: { orderId: order.id, listingId: listing.id },
        payment_intent_data: {
          application_fee_amount: order.feeCents,
          transfer_data: { destination: listing.seller.stripeAccountId },
          metadata: { orderId: order.id },
        },
      },
      { idempotencyKey: order.id },
    );
    sessionId = session.id;

    await prisma.order.update({
      where: { id: order.id },
      data: { stripeCheckoutSessionId: session.id },
    });
    if (!session.url) throw new Error("Stripe did not return a checkout page.");
    redirect(session.url);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (sessionId) await stripe.checkout.sessions.expire(sessionId).catch(() => undefined);
    if (orderId) await releaseOrderHold(orderId);
    return { error: stripeMessage(error) };
  }
}

export async function beginStripeOnboarding() {
  const user = await requireUser();
  const result = await createOnboardingLink(user);
  if ("error" in result) {
    redirect(`/account/sales?error=${encodeURIComponent(result.error)}`);
  }
  redirect(result.url);
}

export async function markShipped(formData: FormData) {
  const user = await requireUser();
  const orderId = String(formData.get("orderId") ?? "");
  const trackingNumber = String(formData.get("trackingNumber") ?? "").trim();
  if (!/^[A-Za-z0-9 -]{4,64}$/.test(trackingNumber)) {
    redirect("/account/sales?error=Enter%20a%20tracking%20number%20using%20letters%2C%20numbers%2C%20spaces%2C%20or%20hyphens");
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { listing: true },
  });
  if (!order || order.listing.sellerId !== user.id) {
    redirect("/account/sales?error=That%20order%20was%20not%20found");
  }
  if (order.status !== "paid") {
    redirect("/account/sales?error=Only%20paid%20orders%20can%20be%20marked%20shipped");
  }

  await prisma.order.update({
    where: { id: order.id },
    data: { status: "shipped", trackingNumber },
  });
  revalidatePath("/account/sales");
  revalidatePath("/account/orders");
  refresh();
  redirect("/account/sales");
}

export async function refundOrder(formData: FormData) {
  const user = await requireUser();
  const orderId = String(formData.get("orderId") ?? "");
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { listing: true },
  });
  if (!order || order.listing.sellerId !== user.id || order.status !== "paid") {
    redirect("/account/sales?error=Only%20paid%20orders%20that%20have%20not%20shipped%20can%20be%20refunded");
  }
  if (!order.stripePaymentIntentId) {
    redirect("/account/sales?error=This%20order%20has%20no%20Stripe%20payment%20to%20refund");
  }

  const stripe = getStripe();
  if (!stripe) redirect("/account/sales?error=Stripe%20is%20not%20configured");

  try {
    await stripe.refunds.create({
      payment_intent: order.stripePaymentIntentId,
      reverse_transfer: true,
      refund_application_fee: true,
    });
    await markOrderRefunded(order.id);
  } catch (error) {
    redirect(`/account/sales?error=${encodeURIComponent(stripeMessage(error))}`);
  }

  revalidatePath("/account/sales");
  revalidatePath("/account/orders");
  revalidatePath(`/listing/${order.listingId}`);
  revalidatePath("/");
  refresh();
  redirect("/account/sales");
}
