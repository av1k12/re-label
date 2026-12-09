"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signInAction, signUpAction, type AuthState } from "@/lib/actions/auth";
import { primaryButton, textInput } from "@/lib/styles";

const initialState: AuthState = { error: null };

export function CredentialsForm({
  mode,
  callbackUrl,
  refCode = "",
}: {
  mode: "signin" | "signup";
  callbackUrl: string;
  refCode?: string;
}) {
  const [state, action, pending] = useActionState(mode === "signin" ? signInAction : signUpAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      {refCode ? <input type="hidden" name="ref" value={refCode} /> : null}
      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {mode === "signup" ? (
        <label className="block text-sm font-medium">
          Name
          <input name="name" required autoComplete="name" className={`${textInput} mt-1`} />
        </label>
      ) : null}
      <label className="block text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="email" className={`${textInput} mt-1`} />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          required
          minLength={mode === "signup" ? 8 : undefined}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          className={`${textInput} mt-1`}
        />
      </label>
      <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
        {pending ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
      </button>
      {mode === "signin" ? (
        <p className="text-sm text-muted">
          New here? <Link href="/signup" className="font-medium text-rose">Create an account</Link>
        </p>
      ) : (
        <p className="text-sm text-muted">
          Already have an account? <Link href="/signin" className="font-medium text-rose">Sign in</Link>
        </p>
      )}
    </form>
  );
}
