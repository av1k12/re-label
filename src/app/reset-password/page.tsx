"use client";

import { Suspense } from "react";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { resetPasswordAction, type AuthState } from "@/lib/actions/auth";
import { primaryButton, textInput } from "@/lib/styles";

const initialState: AuthState = { error: null };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthCardSkeleton />}>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, action, pending] = useActionState(resetPasswordAction, initialState);

  if (!token) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Reset password</h1>
        <p className="mt-2 text-sm text-muted">
          This link is missing its reset token. Ask for a new reset link from the sign-in page.
        </p>
        <Link href="/forgot-password" className={`${primaryButton} mt-5 w-full`}>
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Reset password</h1>
      <p className="mt-2 text-sm text-muted">Choose a new password for your account.</p>
      <form action={action} className="mt-5 space-y-4">
        <input type="hidden" name="token" value={token} />
        {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
        <label className="block text-sm font-medium">
          New password
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={`${textInput} mt-1`}
          />
          <span className="mt-1 block text-xs font-normal text-muted">At least 8 characters.</span>
        </label>
        <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
          {pending ? "Please wait…" : "Reset password"}
        </button>
      </form>
    </div>
  );
}

function AuthCardSkeleton() {
  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6" aria-hidden="true">
      <div className="h-8 w-40 animate-pulse rounded bg-line" />
      <div className="mt-5 space-y-4">
        <div className="h-11 animate-pulse rounded-md bg-line" />
        <div className="h-11 animate-pulse rounded-full bg-line" />
      </div>
    </div>
  );
}
