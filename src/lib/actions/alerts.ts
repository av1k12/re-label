"use server";

import { refresh } from "next/cache";
import { markSalesSeen } from "@/lib/alerts";
import { requireUser } from "@/lib/session";

export async function acknowledgeSales() {
  const user = await requireUser();
  await markSalesSeen(user.id);
  refresh();
}
