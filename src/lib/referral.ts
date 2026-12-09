import { prisma } from "@/lib/prisma";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomReferralCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export async function uniqueReferralCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = randomReferralCode();
    const existing = await prisma.user.findUnique({ where: { referralCode: code } });
    if (!existing) return code;
  }
  throw new Error("Couldn't create a referral code. Try again.");
}

export async function referrerForCode(code: string, newEmail: string) {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const referrer = await prisma.user.findUnique({ where: { referralCode: normalized } });
  if (!referrer || referrer.email === newEmail) return null;
  return referrer;
}

export function freeShippingCents(buyer: { freeShippingCredits: number }, shippingCents: number) {
  return buyer.freeShippingCredits > 0 ? 0 : shippingCents;
}
