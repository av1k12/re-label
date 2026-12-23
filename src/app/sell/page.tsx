import { Suspense } from "react";
import { connection } from "next/server";
import { SellForm } from "@/components/SellForm";
import { GIFT_LIMIT, GIFT_LISTINGS, GIFT_SALES } from "@/lib/gift-card";
import { feePercentLabel } from "@/lib/money";
import { promoSpotsLeft } from "@/lib/promo";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Sell" };

export default function SellPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading sell form…</p>}>
      <SellContent />
    </Suspense>
  );
}

async function SellContent() {
  await connection();
  await requireUser("/sell");
  const spotsLeft = await promoSpotsLeft();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Sell an item</h1>
      <p className="mt-2 text-sm text-muted">
        Put the monogram in the circles. Use the title for what the object is.
      </p>
      {spotsLeft > 0 ? (
        <p className="mt-2 text-sm">
          The first {GIFT_LIMIT} people to publish {GIFT_LISTINGS} listings and sell {GIFT_SALES} items get a
          $10 gift card. {spotsLeft} spots left.
        </p>
      ) : null}
      <div className="mb-4 sm:mb-6" />
      <div className="rounded-lg border border-line bg-white p-4 sm:p-5">
        <SellForm feeLabel={feePercentLabel()} />
      </div>
    </div>
  );
}
