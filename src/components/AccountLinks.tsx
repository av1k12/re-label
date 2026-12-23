import Link from "next/link";
import { connection } from "next/server";
import { SaleBadge } from "@/components/SaleBadge";
import { cartCount } from "@/lib/actions/cart";
import { unreadSaleCount } from "@/lib/alerts";
import { unreadMessageCount } from "@/lib/messages";
import { currentUser } from "@/lib/session";
import { primaryButton } from "@/lib/styles";

export async function AccountLinks() {
  await connection();
  const user = await currentUser();
  const [saleCount, messageCount, cartItemCount] = user
    ? await Promise.all([unreadSaleCount(user.id), unreadMessageCount(user.id), cartCount(user.id)])
    : [0, 0, 0];

  return (
    <nav className="flex min-w-0 flex-nowrap items-center justify-end gap-x-3 text-sm sm:gap-x-4" aria-label="Account">
      <Link href="/sell" className={`${primaryButton} shrink-0`}>
        Sell
      </Link>
      <Link href="/cart" className="inline-flex shrink-0 items-center text-muted hover:text-foreground">
        Cart
        <SaleBadge count={cartItemCount} hidePrefix="/cart" />
      </Link>
      {user ? (
        <>
          <Link href="/account/messages" className="inline-flex shrink-0 items-center text-muted hover:text-foreground">
            Messages
            <SaleBadge count={messageCount} hidePrefix="/account/messages" />
          </Link>
          <Link href="/account/sales" className="inline-flex shrink-0 items-center text-muted hover:text-foreground">
            Sales
            <SaleBadge count={saleCount} />
          </Link>
          <Link href="/account" className="inline-flex max-w-28 items-center font-medium hover:text-rose sm:max-w-48">
            <span className="truncate">{user.name}</span>
          </Link>
        </>
      ) : (
        <Link href="/signin" className="shrink-0 font-medium hover:text-rose">
          Sign in
        </Link>
      )}
    </nav>
  );
}
