-- The Christmas promo now pays $10 cash via a Stripe transfer to the
-- seller's Connect account instead of site credit. payoutStatus tracks
-- the transfer; a grant stays "pending" until its transfer succeeds, and
-- the payout flow retries pending grants on the next eligibility check.
ALTER TABLE "PromoGrant" ADD COLUMN "payoutStatus" TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE "PromoGrant" ADD COLUMN "stripeTransferId" TEXT;

-- Grants created before cash payouts existed were already fulfilled as
-- site credit; mark them paid so they are not paid again in cash.
UPDATE "PromoGrant" SET "payoutStatus" = 'paid' WHERE "stripeTransferId" IS NULL;
