"use server";

import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { sendEmail } from "@/lib/email";
import { getOrigin, isRedirectError, safeCallbackPath } from "@/lib/http";
import { countListingForPromo } from "@/lib/promo";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { referrerForCode, uniqueReferralCode } from "@/lib/referral";
import { currentUser } from "@/lib/session";
import { listingIsPublic } from "@/lib/initial-watches";

export type AuthState = { error: string | null; message?: string };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DUPLICATE_SIGNUP_MESSAGE =
  "If that email is new here, check your inbox to verify it. If you already have an account, sign in.";

function hashToken(raw: string) {
  return createHash("sha256").update(raw).digest("hex");
}

function passwordTooLong(password: string) {
  // bcrypt only uses the first 72 bytes; a longer password would be
  // silently truncated, so two different long passwords sharing a 72-byte
  // prefix would match.
  return new TextEncoder().encode(password).length > 72;
}

async function createVerificationToken(userId: string, purpose: "email_verify" | "password_reset", hours: number) {
  const raw = randomBytes(32).toString("hex");
  // Invalidate any prior unused token for the same user and purpose, so
  // only the newest link works.
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { userId, purpose, usedAt: null } }),
    prisma.verificationToken.create({
      data: {
        userId,
        purpose,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000),
      },
    }),
  ]);
  return raw;
}

async function sendVerificationEmail(email: string, rawToken: string) {
  const origin = await getOrigin();
  await sendEmail({
    to: email,
    subject: "Verify your email for Re-Label",
    text: `Welcome to Re-Label! Verify your email to list and buy:\n\n${origin}/verify-email?token=${rawToken}\n\nThis link expires in 24 hours. If you didn't create this account, you can ignore this email.`,
  });
}

export async function signInAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim();
  const password = String(formData.get("password") ?? "");
  const callbackUrl = safeCallbackPath(String(formData.get("callbackUrl") ?? "/"));

  if (!email || !password) return { error: "Enter your email and password." };

  const ip = await getClientIp();
  const { allowed } = await checkRateLimit(`signin:${ip}:${email}`, 5, 15 * 60 * 1000);
  if (!allowed) return { error: "Too many attempts. Try again later." };

  try {
    await signIn("credentials", { email, password, redirectTo: callbackUrl });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (error instanceof AuthError) return { error: "Email or password is incorrect." };
    throw error;
  }
  return { error: null };
}

export async function signUpAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim();
  const password = String(formData.get("password") ?? "");
  const callbackUrl = safeCallbackPath(String(formData.get("callbackUrl") ?? "/"));

  if (name.length < 1 || name.length > 60) return { error: "Enter your name." };
  if (!emailPattern.test(email)) return { error: "Enter a valid email." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  if (passwordTooLong(password)) return { error: "Use a password of 72 characters or fewer." };

  const ip = await getClientIp();
  const { allowed } = await checkRateLimit(`signup:${ip}`, 5, 60 * 60 * 1000);
  if (!allowed) return { error: "Too many attempts. Try again later." };

  const refCode = String(formData.get("ref") ?? "");
  const referrer = await referrerForCode(refCode, email);
  const referralCode = await uniqueReferralCode();
  const passwordHash = await bcrypt.hash(password, 12);

  let createdId: string | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          referralCode,
          referredById: referrer?.id,
        },
      });
      createdId = created.id;
      if (referrer) {
        await tx.referral.create({
          data: { referrerId: referrer.id, referredUserId: created.id, status: "pending" },
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Do not reveal that an account with this email already exists.
      return { error: null, message: DUPLICATE_SIGNUP_MESSAGE };
    }
    throw error;
  }

  if (createdId) {
    try {
      const rawToken = await createVerificationToken(createdId, "email_verify", 24);
      await sendVerificationEmail(email, rawToken);
    } catch {
      // Signup still succeeds if the verification email fails; the user can
      // resend it from their account page.
    }
  }

  try {
    await signIn("credentials", { email, password, redirectTo: callbackUrl });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    throw error;
  }
  return { error: null };
}

export async function resendVerificationEmail(formData: FormData): Promise<never> {
  const redirectTo = safeCallbackPath(String(formData.get("redirectTo") ?? "/account"));
  const sessionUser = await currentUser();
  const email = sessionUser?.email ?? String(formData.get("email") ?? "").toLowerCase().trim();
  const user = email ? await prisma.user.findUnique({ where: { email } }) : null;
  if (user) {
    const { allowed } = await checkRateLimit(`resend-verify:${user.id}`, 3, 60 * 60 * 1000);
    if (allowed) {
      try {
        const rawToken = await createVerificationToken(user.id, "email_verify", 24);
        await sendVerificationEmail(user.email, rawToken);
      } catch {
        // Still redirect with the same confirmation; the account page banner
        // stays visible so the user can try again.
      }
    }
  }
  redirect(`${redirectTo}${redirectTo.includes("?") ? "&" : "?"}resent=1`);
}

export async function requestPasswordReset(_state: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim();
  // Always show the same message whether or not the email exists, so the
  // response never reveals whether an account exists for that email.
  const message = "If an account exists for that email, a password reset link is on its way.";
  if (emailPattern.test(email)) {
    // Rate-limit reset requests per IP and per email so one caller can't
    // flood a victim's inbox with reset emails.
    const ip = await getClientIp();
    const [byIp, byEmail] = await Promise.all([
      checkRateLimit(`reset-pw:${ip}`, 5, 60 * 60 * 1000),
      checkRateLimit(`reset-pw:${email}`, 5, 60 * 60 * 1000),
    ]);
    if (!byIp.allowed || !byEmail.allowed) return { error: null, message };
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      try {
        const rawToken = await createVerificationToken(user.id, "password_reset", 1);
        const origin = await getOrigin();
        await sendEmail({
          to: user.email,
          subject: "Reset your Re-Label password",
          text: `Reset your Re-Label password:\n\n${origin}/reset-password?token=${rawToken}\n\nThis link expires in 1 hour. If you didn't ask for this, you can ignore this email.`,
        });
      } catch {
        // Keep the neutral message even if sending fails.
      }
    }
  }
  return { error: null, message };
}

export async function resetPasswordAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  const rawToken = String(formData.get("token") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!rawToken) return { error: "This reset link is invalid." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  if (passwordTooLong(password)) return { error: "Use a password of 72 characters or fewer." };

  const token = await prisma.verificationToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
  if (!token || token.purpose !== "password_reset" || token.usedAt || token.expiresAt < new Date()) {
    return { error: "This reset link is invalid or has expired. Ask for a new one from the sign-in page." };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: token.userId }, data: { passwordHash } }),
    prisma.verificationToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
  ]);
  redirect("/signin?reset=1");
}

// Consumes an email-verification token on POST, never on GET: email
// scanners and link prefetchers follow GET links, which used to verify
// the account before the user ever clicked. The verify page shows a
// confirmation button that posts here.
export async function verifyEmailAction(formData: FormData): Promise<never> {
  const rawToken = String(formData.get("token") ?? "").trim();
  const token = rawToken
    ? await prisma.verificationToken.findUnique({ where: { tokenHash: hashToken(rawToken) } })
    : null;
  if (!token || token.purpose !== "email_verify" || token.usedAt || token.expiresAt < new Date()) {
    redirect("/verify-email?expired=1");
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: token.userId }, data: { emailVerifiedAt: new Date() } }),
    prisma.verificationToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
  ]);

  // Catch-up: listings published before verifying never counted toward the
  // promo while the seller was unverified. Count them now so the grant can
  // still be earned.
  const listings = await prisma.listing.findMany({ where: { sellerId: token.userId } });
  for (const listing of listings) {
    if (listingIsPublic(listing.status)) {
      await countListingForPromo(listing.id);
    }
  }

  redirect("/verify-email?verified=1");
}
