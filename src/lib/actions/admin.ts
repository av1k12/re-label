"use server";

import { redirect } from "next/navigation";
import { adminPasswordMatches, clearAdminCookie, setAdminCookie } from "@/lib/admin-auth";

export async function adminLogin(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (!adminPasswordMatches(password) || !(await setAdminCookie())) {
    redirect("/admin?error=1");
  }
  redirect("/admin");
}

export async function adminLogout() {
  await clearAdminCookie();
  redirect("/admin");
}
