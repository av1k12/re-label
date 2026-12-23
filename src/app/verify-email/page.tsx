import { createHash } from "node:crypto";
import Link from "next/link";
import { connection } from "next/server";
import { resendVerificationEmail, verifyEmailAction } from "@/lib/actions/auth";
import { readParam } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { primaryButton, secondaryButton, textInput } from "@/lib/styles";

export const metadata = { title: "Verify email" };

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <VerifyEmailContent searchParams={searchParams} />;
}

async function VerifyEmailContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const rawToken = readParam(params, "token").trim();
  const resent = readParam(params, "resent") === "1";
  const verified = readParam(params, "verified") === "1";
  const expired = readParam(params, "expired") === "1";

  if (verified) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Email verified</h1>
        <p className="mt-2 text-sm text-muted">
          Thanks — your email is verified. You can now list items and buy.
        </p>
        <Link href="/account" className={`${primaryButton} mt-5 w-full`}>
          Go to your account
        </Link>
      </div>
    );
  }

  if (!rawToken && !expired) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Verify your email</h1>
        <p className="mt-2 text-sm text-muted">
          This link is missing its verification token. Ask for a new verification email below.
        </p>
        <div className="mt-5">
          <ResendForm />
        </div>
      </div>
    );
  }

  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const token = await prisma.verificationToken.findUnique({ where: { tokenHash } });

  if (token && token.purpose === "email_verify" && token.usedAt) {
    const user = await prisma.user.findUnique({ where: { id: token.userId } });
    if (user?.emailVerifiedAt) {
      return (
        <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
          <h1 className="text-2xl font-semibold tracking-tight">Email already verified</h1>
          <p className="mt-2 text-sm text-muted">Your email is already verified. You can list and buy.</p>
          <Link href="/account" className={`${primaryButton} mt-5 w-full`}>
            Go to your account
          </Link>
        </div>
      );
    }
  }

  if (!rawToken || expired || !token || token.purpose !== "email_verify" || token.usedAt || token.expiresAt < new Date()) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Verification link expired</h1>
        <p className="mt-2 text-sm text-muted">
          This verification link is invalid or has expired. Ask for a new one below.
        </p>
        {resent ? (
          <p className="mt-3 text-sm text-muted">Verification email sent. Check your inbox.</p>
        ) : null}
        <div className="mt-5">
          <ResendForm />
        </div>
      </div>
    );
  }

  // The token is valid, but visiting this link does not verify the account:
  // email scanners and link prefetchers follow GET links. The user
  // confirms with the button below, which consumes the token on POST.
  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Confirm your email</h1>
      <p className="mt-2 text-sm text-muted">
        Click below to verify your email. You can then list items and buy.
      </p>
      <form action={verifyEmailAction} className="mt-5">
        <input type="hidden" name="token" value={rawToken} />
        <button type="submit" className={`${primaryButton} w-full`}>
          Verify my email
        </button>
      </form>
    </div>
  );
}

function ResendForm() {
  return (
    <form action={resendVerificationEmail} className="space-y-4">
      <input type="hidden" name="redirectTo" value="/verify-email" />
      <label className="block text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="email" className={`${textInput} mt-1`} />
      </label>
      <button type="submit" className={`${secondaryButton} w-full`}>
        Resend verification email
      </button>
    </form>
  );
}
