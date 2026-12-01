"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SaleBadge } from "@/components/SaleBadge";

const LINKS = [
  { href: "/account", label: "Profile" },
  { href: "/account/messages", label: "Messages" },
  { href: "/account/listings", label: "Listings" },
  { href: "/account/orders", label: "Purchases" },
  { href: "/account/sales", label: "Sales" },
];

export function AccountNav({ unreadSales = 0, unreadMessages = 0 }: { unreadSales?: number; unreadMessages?: number }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-2 overflow-x-auto md:flex-col" aria-label="Your account">
      {LINKS.map((link) => {
        const active =
          link.href === "/account/messages"
            ? pathname === link.href || pathname.startsWith("/account/messages/")
            : pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "inline-flex shrink-0 items-center rounded-full bg-rose px-3 py-2 text-sm font-semibold text-white"
                : "inline-flex shrink-0 items-center rounded-full px-3 py-2 text-sm text-muted hover:bg-white hover:text-foreground"
            }
          >
            {link.label}
            {link.href === "/account/sales" ? <SaleBadge count={unreadSales} /> : null}
            {link.href === "/account/messages" ? (
              <SaleBadge count={unreadMessages} hidePrefix="/account/messages" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
