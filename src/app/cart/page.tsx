import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { getCartItems, removeFromCart, startCartCheckout, type CartItemWithListing } from "@/lib/actions/cart";
import { cancelPendingOrder, releaseExpiredHolds, unitsAvailable } from "@/lib/holds";
import { readParam } from "@/lib/http";
import { formatMoney } from "@/lib/money";
import { currentUser } from "@/lib/session";
import { primaryButton, secondaryButton, textInput } from "@/lib/styles";

export const metadata = { title: "Cart" };

export default function CartPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading cart…</p>}>
      <CartContent searchParams={searchParams} />
    </Suspense>
  );
}

function unavailableReason(item: CartItemWithListing, userId: string) {
  const listing = item.listing;
  if (listing.sellerId === userId) return "This is your own listing.";
  if (listing.status === "sold") return "This item sold.";
  if (listing.status !== "active" && listing.status !== "reserved") return "This item was removed.";
  if (unitsAvailable(listing) < 1) return "Someone else is checking out the last one.";
  return null;
}

function CartItemRow({ item, unavailable }: { item: CartItemWithListing; unavailable: string | null }) {
  const listing = item.listing;
  const image = listing.images[0];
  return (
    <li className="flex gap-4 rounded-lg border border-line bg-white p-4">
      <Link href={`/listing/${listing.id}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-md bg-blush">
        {image ? (
          <img src={image.url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-rose">
            {listing.initials}
          </span>
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/listing/${listing.id}`} className="font-medium hover:text-rose">
          {listing.initials} {listing.title}
        </Link>
        <p className="text-sm text-muted">
          Sold by{" "}
          <Link href={`/seller/${listing.sellerId}`} className="hover:text-rose">
            {listing.seller.name}
          </Link>
        </p>
        {unavailable ? (
          <p className="mt-1 text-sm text-danger">{unavailable}</p>
        ) : (
          <p className="mt-1 text-sm text-muted">
            {listing.shippingCents === 0 ? "Free shipping" : `${formatMoney(listing.shippingCents)} shipping`}
          </p>
        )}
        <form action={removeFromCart} className="mt-2">
          <input type="hidden" name="listingId" value={listing.id} />
          <button type="submit" className="text-sm font-medium text-muted hover:text-rose">
            Remove
          </button>
        </form>
      </div>
      <p className="shrink-0 font-semibold">{formatMoney(listing.priceCents)}</p>
    </li>
  );
}

async function CartContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const user = await currentUser();
  if (!user) redirect("/signin?callbackUrl=/cart");
  const params = await searchParams;
  const error = readParam(params, "error");
  const cancelled = readParam(params, "checkout") === "cancelled";
  if (cancelled) {
    const orderIds = readParam(params, "orders")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    for (const orderId of orderIds) {
      await cancelPendingOrder(orderId, user.id);
    }
  }
  await releaseExpiredHolds();

  const items = await getCartItems(user.id);
  const available: CartItemWithListing[] = [];
  const unavailable: { item: CartItemWithListing; reason: string }[] = [];
  for (const item of items) {
    const reason = unavailableReason(item, user.id);
    if (reason) unavailable.push({ item, reason });
    else available.push(item);
  }

  const groups = new Map<string, { sellerName: string; items: CartItemWithListing[] }>();
  for (const item of available) {
    const group = groups.get(item.listing.sellerId) ?? { sellerName: item.listing.seller.name, items: [] };
    group.items.push(item);
    groups.set(item.listing.sellerId, group);
  }

  const itemsTotal = available.reduce((sum, item) => sum + item.listing.priceCents, 0);
  const shippingTotal = available.reduce((sum, item) => sum + item.listing.shippingCents, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Cart</h1>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {cancelled ? (
        <p className="rounded-md border border-line bg-white px-3 py-2 text-sm">
          Checkout canceled. The hold was released and nothing was charged.
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="text-sm text-muted">
          Your cart is empty.{" "}
          <Link href="/" className="font-medium text-rose hover:underline">
            Keep browsing
          </Link>
        </p>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            {[...groups.entries()].map(([sellerId, group]) => (
              <section key={sellerId} className="space-y-3">
                <h2 className="text-sm font-semibold text-muted">Sold by {group.sellerName}</h2>
                <ul className="space-y-3">
                  {group.items.map((item) => (
                    <CartItemRow key={item.id} item={item} unavailable={null} />
                  ))}
                </ul>
              </section>
            ))}
            {unavailable.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-muted">No longer available</h2>
                <p className="text-sm text-muted">
                  These items can&apos;t be checked out. Remove them to continue with the rest of your cart.
                </p>
                <ul className="space-y-3">
                  {unavailable.map(({ item, reason }) => (
                    <CartItemRow key={item.id} item={item} unavailable={reason} />
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <aside className="space-y-4 rounded-lg border border-line bg-white p-5">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Items ({available.length})</dt>
                <dd>{formatMoney(itemsTotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Shipping</dt>
                <dd>{shippingTotal === 0 ? "Free" : formatMoney(shippingTotal)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-line pt-2 font-semibold">
                <dt>Subtotal</dt>
                <dd>{formatMoney(itemsTotal + shippingTotal)}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted">
              Gift card credit and free shipping apply at checkout. Items from different sellers are paid in
              separate steps.
            </p>
            {available.length > 0 ? (
              <form action={startCartCheckout} className="space-y-3">
                <div className="space-y-2">
                  <p className="text-sm font-medium">Shipping address</p>
                  <p className="text-sm text-muted">
                    Needed only if your gift card covers the full total — otherwise Stripe collects it at
                    checkout.
                  </p>
                  <input name="shipName" placeholder="Name" autoComplete="name" className={textInput} />
                  <input name="line1" placeholder="Street address" autoComplete="address-line1" className={textInput} />
                  <input name="line2" placeholder="Apt, suite (optional)" autoComplete="address-line2" className={textInput} />
                  <input name="city" placeholder="City" autoComplete="address-level2" className={textInput} />
                  <div className="grid grid-cols-2 gap-2">
                    <input name="state" placeholder="State" autoComplete="address-level1" maxLength={2} className={`${textInput} uppercase`} />
                    <input name="postalCode" placeholder="ZIP" autoComplete="postal-code" className={textInput} />
                  </div>
                </div>
                <button type="submit" className={`${primaryButton} w-full`}>
                  Checkout
                </button>
              </form>
            ) : (
              <Link href="/" className={`${secondaryButton} w-full`}>
                Keep browsing
              </Link>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
