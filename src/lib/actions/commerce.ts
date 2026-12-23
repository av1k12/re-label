"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { addressFromForm } from "@/lib/address";
import { createOnboardingLink } from "@/lib/connect";
import { chargeLines, chargeSplit, creditToApply } from "@/lib/gift-card";
import { HOLD_MS, deriveListingStatus, releaseExpiredHolds, releaseOrderHold, unitsAvailable } from "@/lib/holds";
import { getOrigin, isRedirectError } from "@/lib/http";
import { platformFeeCents } from "@/lib/money";
import { markOrderPaid, markOrderRefunded, paySellerCreditShortfall } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { getStripe, stripeConfigured, stripeMessage } from "@/lib/stripe";
import { emailVerified } from "@/lib/verification";

export type CheckoutState = { error: string | null };

export async function startCheckout(_state: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const user = await requireUser();
  if (!emailVerified(user)) {
    return { error: "Verify your email before checking out." };
  }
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
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const buyer = await tx.user.findUnique({ where: { id: user.id } });
      const freeShippingUsed = (buyer?.freeShippingCredits ?? 0) > 0 && listing.shippingCents > 0;
      const effectiveShipping = freeShippingUsed ? 0 : listing.shippingCents;
      if (freeShippingUsed) {
        await tx.user.update({
          where: { id: user.id },
          data: { freeShippingCredits: { decrement: 1 } },
        });
      }
      const creditCents = creditToApply(buyer?.creditCents ?? 0, listing.priceCents + effectiveShipping);
      if (creditCents > 0) {
        await tx.user.update({
          where: { id: user.id },
          data: { creditCents: { decrement: creditCents } },
        });
      }
      return tx.order.create({
        data: {
          buyerId: user.id,
          listingId: listing.id,
          amountCents: listing.priceCents,
          shippingCents: effectiveShipping,
          feeCents: platformFeeCents(listing.priceCents),
          creditCents,
          freeShippingUsed,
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

    const split = chargeSplit(order.amountCents, order.shippingCents, order.feeCents, order.creditCents);
    if (split.platformTransfer > 0) {
      const balance = await stripe.balance.retrieve();
      const available = balance.available.find((row) => row.currency === "usd")?.amount ?? 0;
      if (available < split.platformTransfer) {
        throw new Error("Gift card payouts are waiting on the Stripe balance. Try again shortly.");
      }
    }

    if (split.buyerPays === 0) {
      const address = addressFromForm(formData);
      if (!address) throw new Error("Enter a US shipping address to use your gift card.");
      await markOrderPaid(order.id, {
        paymentIntentId: null,
        checkoutSessionId: null,
        amountTotal: 0,
        address,
      });
      await paySellerCreditShortfall(order.id);
      revalidatePath("/account/orders");
      revalidatePath("/account");
      refresh();
      redirect("/account/orders");
    }

    const origin = await getOrigin();
    const lines = chargeLines(order.amountCents, order.shippingCents, order.creditCents);
    const lineItems: {
      quantity: number;
      price_data: {
        currency: "usd";
        unit_amount: number;
        product_data: { name: string };
      };
    }[] = [];
    if (lines.item > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: lines.item,
          product_data: { name: listing.title },
        },
      });
    }
    if (lines.shipping > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: lines.shipping,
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
          ...(split.applicationFee > 0 ? { application_fee_amount: split.applicationFee } : {}),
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
  if (!order.stripePaymentIntentId && order.creditCents <= 0) {
    redirect("/account/sales?error=This%20order%20has%20no%20Stripe%20payment%20to%20refund");
  }

  const stripe = getStripe();
  if (!stripe) redirect("/account/sales?error=Stripe%20is%20not%20configured");

  try {
    if (order.stripePaymentIntentId) {
      await stripe.refunds.create(
        {
          payment_intent: order.stripePaymentIntentId,
          reverse_transfer: true,
          refund_application_fee: true,
        },
        { idempotencyKey: order.id },
      );
    }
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
