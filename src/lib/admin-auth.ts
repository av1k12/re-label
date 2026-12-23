import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

const COOKIE = "rl_admin";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function adminPasswordMatches(input: string) {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected || !input) return false;
  return timingSafeEqual(digest(input), digest(expected));
}

function adminToken() {
  const secret = process.env.AUTH_SECRET;
  const password = process.env.ADMIN_PASSWORD;
  if (!secret || !password) return null;
  // Bind the token to the current admin password hash so rotating
  // ADMIN_PASSWORD invalidates every existing session cookie.
  const passwordHash = createHash("sha256").update(password).digest("hex");
  return createHmac("sha256", secret).update(`re-label-admin:${passwordHash}`).digest("base64url");
}

export async function adminAuthed() {
  const expected = adminToken();
  if (!expected) return false;
  const jar = await cookies();
  const got = jar.get(COOKIE)?.value ?? "";
  const left = Buffer.from(got);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function setAdminCookie() {
  const value = adminToken();
  if (!value) return false;
  const jar = await cookies();
  jar.set(COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: 4 * 60 * 60,
  });
  return true;
}

export async function clearAdminCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: 0,
  });
}
