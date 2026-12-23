"use server";

import { redirect } from "next/navigation";
import { adminPasswordMatches, clearAdminCookie, setAdminCookie } from "@/lib/admin-auth";
import { getClientIp, isRateLimited, recordRateLimitEvent } from "@/lib/rate-limit";

export async function adminLogin(formData: FormData) {
  const ip = await getClientIp();
  // Only failed logins count toward the 5/hour lockout: a correct password
  // must never lock the admin out. Check first, record only on failure.
  if (await isRateLimited(`admin-login:${ip}`, 5, 60 * 60 * 1000)) {
    redirect("/admin?error=locked");
  }
  const password = String(formData.get("password") ?? "");
  if (!adminPasswordMatches(password) || !(await setAdminCookie())) {
    await recordRateLimitEvent(`admin-login:${ip}`);
    redirect("/admin?error=1");
  }
  redirect("/admin");
}

export async function adminLogout() {
  await clearAdminCookie();
  redirect("/admin");
}
