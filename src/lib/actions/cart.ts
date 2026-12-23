"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { addressFromForm } from "@/lib/address";
import { chargeLines, chargeSplit, creditToApply } from "@/lib/gift-card";
import {
  HOLD_MS,
  deriveListingStatus,
  releaseExpiredHolds,
  releaseOrderHold,
  unitsAvailable,
} from "@/lib/holds";
import { getOrigin, isRedirectError } from "@/lib/http";
import { platformFeeCents } from "@/lib/money";
import { markOrderPaid, paySellerCreditShortfall } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { currentUser, requireUser } from "@/lib/session";
import { getStripe, stripeConfigured, stripeMessage } from "@/lib/stripe";
import { emailVerified } from "@/lib/verification";

export type CartState = { error: string | null; message: string | null };

const cartInclude = {
  listing: {
    include: {
      seller: true,
      images: { orderBy: { sortOrder: "asc" as const }, take: 1 },
    },
  },
} as const;

export async function getCartItems(userId: string) {
  return prisma.cartItem.findMany({
    where: { userId },
    include: cartInclude,
    orderBy: { createdAt: "asc" },
  });
}

export type CartItemWithListing = Awaited<ReturnType<typeof getCartItems>>[number];

export async function cartCount(userId: string) {
  return prisma.cartItem.count({ where: { userId } });
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

export async function addToCart(_state: CartState, formData: FormData): Promise<CartState> {
  const listingId = String(formData.get("listingId") ?? "");
  const user = await currentUser();
  if (!user) redirect(`/signin?callbackUrl=/listing/${listingId}`);

  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing || (listing.status !== "active" && listing.status !== "reserved")) {
    return { error: "This item is no longer available.", message: null };
  }
  if (listing.sellerId === user.id) {
    return { error: "You can't add your own listing to your cart.", message: null };
  }
  if (unitsAvailable(listing) < 1) {
    return { error: "Someone else is checking out the last one. Try again shortly.", message: null };
  }

  const existing = await prisma.cartItem.findUnique({
    where: { userId_listingId: { userId: user.id, listingId } },
  });
  if (existing) return { error: null, message: "Already in your cart" };

  try {
    await prisma.cartItem.create({ data: { userId: user.id, listingId } });
  } catch (error) {
    // Unique-constraint race: another request added it first.
    if (isUniqueViolation(error)) return { error: null, message: "Already in your cart" };
    throw error;
  }

  revalidatePath(`/listing/${listingId}`);
  revalidatePath("/cart");
  revalidatePath("/");
  return { error: null, message: "Added to your cart" };
}

export async function removeFromCart(formData: FormData) {
  const user = await requireUser();
  const listingId = String(formData.get("listingId") ?? "");
  await prisma.cartItem.deleteMany({ where: { userId: user.id, listingId } });
  revalidatePath("/cart");
  revalidatePath(`/listing/${listingId}`);
  revalidatePath("/");
}

export async function clearCart() {
  const user = await requireUser();
  await prisma.cartItem.deleteMany({ where: { userId: user.id } });
  revalidatePath("/cart");
  revalidatePath("/");
}

type AvailabilityProblem = { title: string; reason: string };

async function availabilityProblem(
  item: CartItemWithListing,
  userId: string,
): Promise<AvailabilityProblem | null> {
  const listing = item.listing;
  if (listing.sellerId === userId) return { title: listing.title, reason: "it is your own listing" };
  if (listing.status === "sold") return { title: listing.title, reason: "it sold" };
  if (listing.status !== "active" && listing.status !== "reserved") {
    return { title: listing.title, reason: "it was removed" };
  }
  if (!listing.seller.stripeOnboardingComplete || !listing.seller.stripeAccountId) {
    return { title: listing.title, reason: "that seller hasn't finished payout setup" };
  }
  if (unitsAvailable(listing) < 1) {
    const ownHold = await prisma.order.findFirst({
      where: { buyerId: userId, listingId: listing.id, status: "pending" },
      select: { id: true },
    });
    if (ownHold) {
      return {
        title: listing.title,
        reason: "you already have it in checkout — finish or cancel that checkout first",
      };
    }
    return { title: listing.title, reason: "someone else is checking out the last one" };
  }
  return null;
}

/**
 * Create a pending order for one cart listing, holding a unit for 31 minutes.
 * Mirrors the hold transaction in startCheckout (src/lib/actions/commerce.ts):
 * row-lock the listing, re-check availability, increment held, then apply the
 * buyer's free-shipping credit and gift-card credit with fresh balance reads
 * (the user row is locked first so credit can't be double-spent across groups).
 */
async function createHeldOrder(userId: string, listingId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ${listingId} FOR UPDATE`;
    const listing = await tx.listing.findUnique({
      where: { id: listingId },
      include: { seller: true },
    });
    if (!listing || (listing.status !== "active" && listing.status !== "reserved")) {
      throw new Error("This item is not available.");
    }
    if (listing.sellerId === userId) throw new Error("You can't buy your own listing.");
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
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const buyer = await tx.user.findUnique({ where: { id: userId } });
    const freeShippingUsed = (buyer?.freeShippingCredits ?? 0) > 0 && listing.shippingCents > 0;
    const effectiveShipping = freeShippingUsed ? 0 : listing.shippingCents;
    if (freeShippingUsed) {
      await tx.user.update({
        where: { id: userId },
        data: { freeShippingCredits: { decrement: 1 } },
      });
    }
    const creditCents = creditToApply(buyer?.creditCents ?? 0, listing.priceCents + effectiveShipping);
    if (creditCents > 0) {
      await tx.user.update({
        where: { id: userId },
        data: { creditCents: { decrement: creditCents } },
      });
    }
    return tx.order.create({
      data: {
        buyerId: userId,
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
}

type SellerGroup = {
  sellerId: string;
  sellerName: string;
  stripeAccountId: string;
  items: CartItemWithListing[];
};

/**
 * Multi-seller cart checkout. A Stripe Checkout Session supports only one
 * destination transfer, so the cart is grouped by seller and each group gets
 * its own pending orders + its own Checkout Session. The buyer is walked
 * through the sessions one after another via /cart/checkout.
 *
 * On failure this redirects back to /cart?error=... after releasing every
 * hold it created and expiring every session it created. Orders already
 * marked paid by a gift card (zero-total groups, processed first) stay paid:
 * that purchase completed, and the error names only what is still unpaid.
 */
export async function startCartCheckout(formData: FormData) {
  const user = await requireUser();
  if (!emailVerified(user)) {
    redirect("/cart?error=Verify%20your%20email%20before%20checking%20out.");
  }
  const stripe = getStripe();
  if (!stripe || !stripeConfigured()) {
    redirect("/cart?error=Card%20checkout%20needs%20a%20Stripe%20secret%20key%20in%20the%20environment.");
  }

  await releaseExpiredHolds();

  const items = await getCartItems(user.id);
  if (items.length === 0) redirect("/cart?error=Your%20cart%20is%20empty.");

  const problems: AvailabilityProblem[] = [];
  for (const item of items) {
    const problem = await availabilityProblem(item, user.id);
    if (problem) problems.push(problem);
  }
  if (problems.length > 0) {
    const detail = problems.map((p) => `“${p.title}” (${p.reason})`).join(", ");
    redirect(
      `/cart?error=${encodeURIComponent(
        `These items can't be checked out: ${detail}. Remove them and try again.`,
      )}`,
    );
  }

  const groups = new Map<string, SellerGroup>();
  for (const item of items) {
    const seller = item.listing.seller;
    const group = groups.get(seller.id) ?? {
      sellerId: seller.id,
      sellerName: seller.name,
      stripeAccountId: seller.stripeAccountId ?? "",
      items: [],
    };
    group.items.push(item);
    groups.set(seller.id, group);
  }

  const createdOrderIds: string[] = [];
  const createdSessionIds: string[] = [];

  try {
    const origin = await getOrigin();
    // 1. One pending order per listing, group by group, item by item. Each
    // transaction re-locks its listing row and re-checks availability, so an
    // item another buyer just bought can never be charged for.
    const groupOrders = new Map<string, { id: string; amountCents: number; shippingCents: number; feeCents: number; creditCents: number; listingId: string }[]>();
    for (const group of groups.values()) {
      const orders: { id: string; amountCents: number; shippingCents: number; feeCents: number; creditCents: number; listingId: string }[] = [];
      for (const item of group.items) {
        const order = await createHeldOrder(user.id, item.listingId);
        orders.push(order);
        createdOrderIds.push(order.id);
      }
      groupOrders.set(group.sellerId, orders);
    }

    const address = addressFromForm(formData);

    // 2. Zero-total groups first (gift card covers everything): mark them
    // paid directly, no session. Doing these before any session is created
    // means a later Stripe failure leaves nothing half-charged to unwind.
    const paidGroups: SellerGroup[] = [];
    for (const group of groups.values()) {
      const orders = groupOrders.get(group.sellerId) ?? [];
      const buyerPays = orders.reduce(
        (sum, order) =>
          sum + chargeSplit(order.amountCents, order.shippingCents, order.feeCents, order.creditCents).buyerPays,
        0,
      );
      if (buyerPays !== 0) {
        paidGroups.push(group);
        continue;
      }
      if (!address) {
        throw new Error("Enter a US shipping address to use your gift card.");
      }
      const split = orders.reduce(
        (acc, order) => {
          const part = chargeSplit(order.amountCents, order.shippingCents, order.feeCents, order.creditCents);
          return { platformTransfer: acc.platformTransfer + part.platformTransfer };
        },
        { platformTransfer: 0 },
      );
      if (split.platformTransfer > 0) {
        const balance = await stripe.balance.retrieve();
        const available = balance.available.find((row) => row.currency === "usd")?.amount ?? 0;
        if (available < split.platformTransfer) {
          throw new Error("Gift card payouts are waiting on the Stripe balance. Try again shortly.");
        }
      }
      for (const order of orders) {
        await markOrderPaid(order.id, {
          paymentIntentId: null,
          checkoutSessionId: null,
          amountTotal: 0,
          address,
        });
        await paySellerCreditShortfall(order.id);
      }
    }

    // 3. One Stripe Checkout Session per remaining seller group.
    let firstSessionUrl: string | null = null;
    for (const group of paidGroups) {
      const orders = groupOrders.get(group.sellerId) ?? [];
      // Re-check: an order whose hold expired mid-checkout must not be charged.
      const fresh = await prisma.order.findMany({
        where: { id: { in: orders.map((o) => o.id) } },
        include: { listing: true },
      });
      if (fresh.some((order) => order.status !== "pending")) {
        throw new Error("A hold expired while starting checkout. Try again.");
      }
      const orderIds = fresh.map((order) => order.id);
      let applicationFee = 0;
      let platformTransfer = 0;
      const lineItems: {
        quantity: number;
        price_data: { currency: "usd"; unit_amount: number; product_data: { name: string } };
      }[] = [];
      for (const order of fresh) {
        const split = chargeSplit(order.amountCents, order.shippingCents, order.feeCents, order.creditCents);
        applicationFee += split.applicationFee;
        platformTransfer += split.platformTransfer;
        const lines = chargeLines(order.amountCents, order.shippingCents, order.creditCents);
        if (lines.item > 0) {
          lineItems.push({
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: lines.item,
              product_data: { name: order.listing.title },
            },
          });
        }
        if (lines.shipping > 0) {
          lineItems.push({
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: lines.shipping,
              product_data: { name: `Shipping · ${order.listing.title}` },
            },
          });
        }
      }
      if (platformTransfer > 0) {
        const balance = await stripe.balance.retrieve();
        const available = balance.available.find((row) => row.currency === "usd")?.amount ?? 0;
        if (available < platformTransfer) {
          throw new Error("Gift card payouts are waiting on the Stripe balance. Try again shortly.");
        }
      }
      if (lineItems.length === 0) {
        throw new Error("Something went wrong adding up this order.");
      }

      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          customer_email: user.email,
          client_reference_id: orderIds[0],
          line_items: lineItems,
          shipping_address_collection: { allowed_countries: ["US"] },
          expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
          success_url: `${origin}/cart/checkout?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/cart?checkout=cancelled&orders=${orderIds.join(",")}`,
          metadata: { orderIds: orderIds.join(","), cart: "1" },
          payment_intent_data: {
            ...(applicationFee > 0 ? { application_fee_amount: applicationFee } : {}),
            transfer_data: { destination: group.stripeAccountId },
            metadata: { orderIds: orderIds.join(",") },
          },
        },
        { idempotencyKey: `cart-${orderIds.join("-")}` },
      );
      createdSessionIds.push(session.id);

      await prisma.order.updateMany({
        where: { id: { in: orderIds } },
        data: { stripeCheckoutSessionId: session.id },
      });
      if (!session.url) throw new Error("Stripe did not return a checkout page.");
      firstSessionUrl ??= session.url;
    }

    revalidatePath("/cart");
    revalidatePath("/account/orders");
    revalidatePath("/account");
    if (!firstSessionUrl) {
      // Every group was covered by gift card: nothing left to pay.
      await prisma.cartItem.deleteMany({ where: { userId: user.id } });
      revalidatePath("/");
      redirect("/account/orders");
    }
    redirect(firstSessionUrl);
  } catch (error) {
    if (isRedirectError(error)) throw error;
    for (const sessionId of createdSessionIds) {
      await stripe.checkout.sessions.expire(sessionId).catch(() => undefined);
    }
    for (const orderId of createdOrderIds) {
      await releaseOrderHold(orderId);
    }
    redirect(`/cart?error=${encodeURIComponent(stripeMessage(error))}`);
  }
}
