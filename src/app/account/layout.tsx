import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { AccountNav } from "@/components/AccountNav";
import { unreadSaleCount } from "@/lib/alerts";
import { unreadMessageCount } from "@/lib/messages";
import { currentUser } from "@/lib/session";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-6 md:grid-cols-[11rem_minmax(0,1fr)]">
      <Suspense fallback={<AccountNav />}>
        <AccountNavLoader />
      </Suspense>
      <div>{children}</div>
    </div>
  );
}

async function AccountNavLoader() {
  await connection();
  const user = await currentUser();
  const [unreadSales, unreadMessages] = user
    ? await Promise.all([unreadSaleCount(user.id), unreadMessageCount(user.id)])
    : [0, 0];
  return <AccountNav unreadSales={unreadSales} unreadMessages={unreadMessages} />;
}
