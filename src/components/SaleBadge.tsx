"use client";

import { usePathname } from "next/navigation";

export function SaleBadge({ count, hidePrefix = "/account/sales" }: { count: number; hidePrefix?: string }) {
  const pathname = usePathname();
  const hidden =
    hidePrefix === "/account/sales"
      ? pathname === "/account/sales"
      : pathname === hidePrefix || pathname.startsWith(`${hidePrefix}/`);
  if (count <= 0 || hidden) return null;
  return (
    <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose px-1 text-[11px] font-semibold text-white">
      {count}
    </span>
  );
}
