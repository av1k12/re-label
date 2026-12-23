import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const COOKIE = "rl_admin";
const SESSION_MS = 4 * 60 * 60 * 1000;

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

function passwordHash() {
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!password) return null;
  return createHash("sha256").update(password).digest("hex");
}

export function adminPasswordMatches(input: string) {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected || !input) return false;
  return timingSafeEqual(digest(input), digest(expected));
}

// Each login issues a fresh random token; only its SHA-256 hash is stored
// server-side, bound to the current admin password hash and a 4-hour
// expiry. A leaked cookie value is useless once the session expires, is
// logged out, or the admin password is rotated.
export async function adminAuthed() {
  const current = passwordHash();
  if (!current) return false;
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value ?? "";
  if (!raw) return false;
  const session = await prisma.adminSession.findFirst({
    where: {
      tokenHash: createHash("sha256").update(raw).digest("hex"),
      passwordHash: current,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });
  return session !== null;
}

export async function setAdminCookie() {
  const current = passwordHash();
  if (!current) return false;
  const raw = randomBytes(32).toString("base64url");
  try {
    await prisma.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await prisma.adminSession.create({
      data: {
        tokenHash: createHash("sha256").update(raw).digest("hex"),
        passwordHash: current,
        expiresAt: new Date(Date.now() + SESSION_MS),
      },
    });
  } catch {
    return false;
  }
  const jar = await cookies();
  jar.set(COOKIE, raw, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: SESSION_MS / 1000,
  });
  return true;
}

export async function clearAdminCookie() {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value ?? "";
  if (raw) {
    await prisma.adminSession
      .deleteMany({ where: { tokenHash: createHash("sha256").update(raw).digest("hex") } })
      .catch(() => undefined);
  }
  jar.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: 0,
  });
}
