import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Fraunces, Great_Vibes, Nunito } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { AccountLinks } from "@/components/AccountLinks";
import { Logo } from "@/components/Logo";
import { SearchHeader, SearchHeaderFallback } from "@/components/SearchHeader";
import { feePercentLabel } from "@/lib/money";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

const greatVibes = Great_Vibes({
  variable: "--font-great-vibes",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: {
    default: "Re-Label",
    template: "%s · Re-Label",
  },
  description: "Buy and sell monogrammed clothes, decor, and other initialled goods.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const instant = false;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${nunito.variable} ${fraunces.variable} ${greatVibes.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="contents md:sticky md:top-0 md:z-30 md:block md:border-b md:border-line md:bg-white md:pt-[env(safe-area-inset-top)]">
          <div className="sticky top-0 z-40 border-b border-line bg-white pt-[env(safe-area-inset-top)] md:static md:z-auto md:border-0 md:bg-transparent md:pt-0">
            <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
              <Logo />
              <Suspense
                fallback={
                  <div className="flex shrink-0 items-center gap-3 sm:gap-4" aria-hidden="true">
                    <div className="h-10 w-16 animate-pulse rounded-full bg-gray-200" />
                    <div className="h-4 w-14 animate-pulse rounded bg-gray-200" />
                  </div>
                }
              >
                <AccountLinks />
              </Suspense>
            </div>
          </div>
          <div className="border-b border-line bg-white pt-3 md:border-0 md:bg-transparent md:pt-0">
            <div className="mx-auto w-full max-w-6xl px-4">
              <Suspense fallback={<SearchHeaderFallback />}>
                <SearchHeader />
              </Suspense>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:py-6">{children}</main>
        <Analytics />
        <footer className="border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto w-full max-w-6xl px-4 py-3 text-xs text-muted sm:space-y-2 sm:py-6 sm:text-sm">
            <div className="hidden space-y-2 sm:block">
              <p>Re-Label is a marketplace for monogrammed clothes, decor, and other goods with a letter on them.</p>
              <p>
                Sellers ship each order and add tracking. Unshipped orders can be refunded in full. The marketplace fee
                is {feePercentLabel()} of the item price, and shipping is paid through to the seller.
              </p>
              <p>
                Don&apos;t list weapons, recalled products, or anything you can&apos;t legally resell. Read the{" "}
                <Link href="/terms" className="font-medium text-rose">
                  terms
                </Link>
                ,{" "}
                <Link href="/privacy" className="font-medium text-rose">
                  privacy
                </Link>
                , and{" "}
                <Link href="/prohibited" className="font-medium text-rose">
                  prohibited items
                </Link>
                , or{" "}
                <a href="tel:+15133314504" className="font-medium text-rose">
                  contact 513-331-4504
                </a>
                .
              </p>
            </div>
            <p className="sm:hidden">
              <Link href="/terms" className="font-medium text-rose">
                Terms
              </Link>
              {" · "}
              <Link href="/privacy" className="font-medium text-rose">
                Privacy
              </Link>
              {" · "}
              <Link href="/prohibited" className="font-medium text-rose">
                Prohibited items
              </Link>
              {" · "}
              <a href="tel:+15133314504" className="font-medium text-rose">
                Contact 513-331-4504
              </a>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
