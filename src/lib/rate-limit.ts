import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";

/**
 * Check-only: true when the key already hit the limit inside the window.
 * Records nothing, so callers that must count only failed attempts (admin
 * login) can check first and record the failure separately.
 */
export async function isRateLimited(key: string, limit: number, windowMs: number): Promise<boolean> {
  const windowStart = new Date(Date.now() - windowMs);

  // Best-effort cleanup of stale events; a pruning failure must never
  // break the check itself.
  try {
    await prisma.rateLimitEvent.deleteMany({
      where: { key, createdAt: { lt: windowStart } },
    });
  } catch {
    // Ignore: stale rows only make later counts marginally stricter.
  }

  const count = await prisma.rateLimitEvent.count({
    where: { key, createdAt: { gte: windowStart } },
  });
  return count >= limit;
}

export async function recordRateLimitEvent(key: string): Promise<void> {
  try {
    await prisma.rateLimitEvent.create({ data: { key } });
  } catch {
    // Ignore: a missed event only makes the limit marginally looser.
  }
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean }> {
  if (await isRateLimited(key, limit, windowMs)) return { allowed: false };

  await recordRateLimitEvent(key);
  return { allowed: true };
}

export async function getClientIp(): Promise<string> {
  const headerList = await headers();
  // Vercel sets x-real-ip to the true client IP; trust that first. The
  // first x-forwarded-for entry is client-controlled (Vercel appends the
  // real IP at the end), so never trust it — take the last entry instead.
  const realIp = headerList.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = headerList.get("x-forwarded-for");
  const entries = forwarded?.split(",").map((part) => part.trim()).filter(Boolean) ?? [];
  return entries[entries.length - 1] || "unknown";
}
