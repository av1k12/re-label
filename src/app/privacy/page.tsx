import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 rounded-lg border border-line bg-white p-6 text-sm leading-6">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
      <p>An account stores the name, email, and password hash you enter when you sign up.</p>
      <p>
        Listings store the title, description, initials, price, shipping price, condition, and photos you upload. Photos
        are kept so the listing can be shown to shoppers.
      </p>
      <p>
        Orders store the buyer, the listing, the amounts, the status, the tracking number, and the shipping address
        entered at checkout.
      </p>
      <p>An initials alert stores the account email and the letters until the person unsubscribes.</p>
      <p>
        A seller message stores encrypted text and photos. Only the shopper and the seller in that thread can open
        them.
      </p>
      <p>Vercel Analytics counts page views. Sign-in uses a session cookie on this site.</p>
    </article>
  );
}
