import { Suspense } from "react";
import { connection } from "next/server";
import { SellForm } from "@/components/SellForm";
import { feePercentLabel } from "@/lib/money";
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
  await requireUser();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Sell an item</h1>
      <p className="mt-2 mb-4 text-sm text-muted sm:mb-6">
        Put the monogram in the circles. Use the title for what the object is.
      </p>
      <div className="rounded-lg border border-line bg-white p-4 sm:p-5">
        <SellForm feeLabel={feePercentLabel()} />
      </div>
    </div>
  );
}
