import type { User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getStripe, stripeMessage } from "@/lib/stripe";
import { getOrigin } from "@/lib/http";

export async function syncStripeAccount(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.stripeAccountId) return user;
  const stripe = getStripe();
  if (!stripe) return user;

  const account = await stripe.accounts.retrieve(user.stripeAccountId);
  const complete = Boolean(account.charges_enabled && account.details_submitted);
  if (complete === user.stripeOnboardingComplete) return user;
  return prisma.user.update({
    where: { id: user.id },
    data: { stripeOnboardingComplete: complete },
  });
}

export async function createOnboardingLink(user: User): Promise<{ url: string } | { error: string }> {
  const stripe = getStripe();
  if (!stripe) {
    return { error: "Add STRIPE_SECRET_KEY to enable seller payouts." };
  }

  try {
    let accountId = user.stripeAccountId;
    if (!accountId) {
      const account = await stripe.accounts.create({
        country: "US",
        email: user.email,
        controller: {
          fees: { payer: "application" },
          losses: { payments: "stripe" },
          stripe_dashboard: { type: "express" },
          requirement_collection: "stripe",
        },
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_profile: {
          product_description: "Monogrammed goods sold on Re-Label",
        },
      });
      accountId = account.id;
      await prisma.user.update({
        where: { id: user.id },
        data: { stripeAccountId: accountId },
      });
    }

    const origin = await getOrigin();
    const account = await stripe.accounts.retrieve(accountId);
    if (account.details_submitted && account.charges_enabled) {
      const expressDashboard = account.controller?.stripe_dashboard?.type === "express";
      if (account.type !== "express" && !expressDashboard) {
        return { error: "Payouts are already connected for this account." };
      }
      const login = await stripe.accounts.createLoginLink(accountId);
      return { url: login.url };
    }

    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${origin}/account/sales?stripe=refresh`,
      return_url: `${origin}/account/sales?stripe=return`,
      type: "account_onboarding",
    });
    return { url: link.url };
  } catch (error) {
    return { error: stripeMessage(error) };
  }
}
