"use server";

import { randomBytes } from "node:crypto";
import { MAX_INITIALS, normalizeInitials } from "@/lib/initials";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { currentUser } from "@/lib/session";

export type WatchState = { error: string | null; saved: boolean };

const initialWatch: WatchState = { error: null, saved: false };

export async function watchInitials(_state: WatchState = initialWatch, formData: FormData): Promise<WatchState> {
  const initials = normalizeInitials(String(formData.get("initials") ?? ""));
  const user = await currentUser();
  const email = user?.email.trim().toLowerCase() ?? "";

  if (!email) {
    return { error: "Sign in to get this email.", saved: false };
  }
  if (initials.length < 2 || initials.length > MAX_INITIALS) {
    return { error: "Enter at least two initials.", saved: false };
  }

  const { allowed } = await checkRateLimit(`watch:${user.id}`, 10, 60 * 60 * 1000);
  if (!allowed) {
    return { error: "Too many requests. Try again later.", saved: false };
  }

  await prisma.initialWatch.upsert({
    where: { email_initials: { email, initials } },
    create: {
      email,
      initials,
      token: randomBytes(32).toString("hex"),
    },
    update: {},
  });

  return { error: null, saved: true };
}
