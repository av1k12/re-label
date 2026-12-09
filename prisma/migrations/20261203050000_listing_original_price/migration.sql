-- Public "was" price shown crossed out next to the sale price.
ALTER TABLE "Listing" ADD COLUMN "originalPriceCents" INTEGER;
