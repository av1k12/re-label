"use client";

import { useActionState } from "react";
import Link from "next/link";
import { requestPasswordReset, type AuthState } from "@/lib/actions/auth";
import { primaryButton, textInput } from "@/lib/styles";

const initialState: AuthState = { error: null };

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialState);

  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Forgot password</h1>
      <p className="mt-2 text-sm text-muted">
        Enter the email for your account and we will send you a link to reset your password.
      </p>
      <form action={action} className="mt-5 space-y-4">
        {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
        {state.message ? <p className="text-sm text-muted">{state.message}</p> : null}
        <label className="block text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className={`${textInput} mt-1`} />
        </label>
        <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
          {pending ? "Please wait…" : "Send reset link"}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Remembered it?{" "}
        <Link href="/signin" className="font-medium text-rose">
          Sign in
        </Link>
      </p>
    </div>
  );
}
