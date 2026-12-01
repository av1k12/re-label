import type { Metadata } from "next";

export const metadata: Metadata = { title: "Prohibited items" };

export default function ProhibitedPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 rounded-lg border border-line bg-white p-6 text-sm leading-6">
      <h1 className="text-2xl font-semibold tracking-tight">Prohibited items</h1>
      <p>Do not list any of the following:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Weapons</li>
        <li>Recalled products</li>
        <li>Anything you cannot legally resell</li>
      </ul>
      <p>A listing that breaks these rules can be removed.</p>
    </article>
  );
}
