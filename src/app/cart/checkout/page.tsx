import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { clearCart } from "@/lib/actions/cart";
import { releaseExpiredHolds } from "@/lib/holds";
import { readParam, isRedirectError } from "@/lib/http";
import { syncCheckoutSession } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { currentUser } from "@/lib/session";
import { getStripe } from "@/lib/stripe";
import { revalidatePath } from "next/cache";

export const metadata = { title: "Checkout" };

export default function CartCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Finishing checkout…</p>}>
      <CartCheckoutContent searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Relay between one seller's Stripe Checkout Session and the next. A cart
 * can span sellers, and each seller gets their own session (a session has a
 * single destination transfer), so after each payment Stripe returns here:
 * sync the session that just finished, then send the buyer to the next
 * unpaid session. When none remain, the cart is cleared and the buyer lands
 * on Purchases. Sessions with no URL (already complete or expired) are
 * skipped — an order whose hold expired mid-checkout is never charged.
 */
async function CartCheckoutContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const sessionId = readParam(params, "session_id");
  const user = await currentUser();
  if (!user) {
    redirect(
      `/signin?callbackUrl=/cart/checkout${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ""}`,
    );
  }
  if (sessionId) await syncCheckoutSession(sessionId, user.id);
  await releaseExpiredHolds();

  const stripe = getStripe();
  if (stripe) {
    const pending = await prisma.order.findMany({
      where: { buyerId: user.id, status: "pending", stripeCheckoutSessionId: { not: null } },
      orderBy: { createdAt: "asc" },
      select: { stripeCheckoutSessionId: true },
    });
    for (const order of pending) {
      if (!order.stripeCheckoutSessionId) continue;
      try {
        const session = await stripe.checkout.sessions.retrieve(order.stripeCheckoutSessionId);
        // Only walk through this cart's sessions: a pending single-item
        // checkout abandoned earlier must not hijack the relay.
        if (session.metadata?.cart !== "1") continue;
        if (session.url) redirect(session.url);
      } catch (error) {
        if (isRedirectError(error)) throw error;
        console.error(error);
      }
    }
  }

  // No unpaid session left: this cart checkout is done. Only clear the cart
  // when the buyer actually came back from a Stripe session, so a stray
  // visit to this page can never wipe an unrelated cart.
  if (sessionId) {
    await clearCart();
    revalidatePath("/cart");
  }
  revalidatePath("/account/orders");
  redirect("/account/orders");
  return null;
}
