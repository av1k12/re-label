-- Remove the referral program and all platform free-shipping giveaways.
-- Inverse of 20261202220000_referrals: drop the Referral table, the User
-- referral/free-shipping-credit columns, and the Order free-shipping flag.
-- Existing free-shipping credits are discarded with the columns; no money
-- moves. The gift-card credit feature and the $10 cash promo are untouched.
DROP TABLE "Referral";
ALTER TABLE "User" DROP COLUMN "referralCode";
ALTER TABLE "User" DROP COLUMN "referredById";
ALTER TABLE "User" DROP COLUMN "freeShippingCredits";
ALTER TABLE "Order" DROP COLUMN "freeShippingUsed";
