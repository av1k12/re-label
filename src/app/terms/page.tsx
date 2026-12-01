import type { Metadata } from "next";
import { feePercentLabel } from "@/lib/money";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 rounded-lg border border-line bg-white p-6 text-sm leading-6">
      <h1 className="text-2xl font-semibold tracking-tight">Terms</h1>
      <p>
        Re-Label is a marketplace for monogrammed clothes, decor, and other goods with a letter on them. One account
        can buy and sell.
      </p>
      <p>
        Sellers set the item price and the shipping price, then ship the order and add a tracking number. The
        marketplace fee is {feePercentLabel()} of the item price. Shipping is paid through to the seller.
      </p>
      <p>
        An order that has not shipped can be refunded in full. Once the seller marks it shipped, the refund option on
        the sale closes.
      </p>
      <p>Listings have to follow the prohibited items rules. Re-Label can remove a listing that does not.</p>
    </article>
  );
}
