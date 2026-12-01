import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="text-2xl font-semibold">That page is not here</h1>
      <p className="mt-2 text-sm text-muted">The listing may have been removed, or the address is off.</p>
      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-rose">
        Back to the shop
      </Link>
    </div>
  );
}
