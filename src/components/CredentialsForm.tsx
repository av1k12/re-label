"use client";

import { useActionState, useState } from "react";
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
  // Controlled email so a failed sign-in keeps the typed email visible.
  // The password stays uncontrolled so the browser clears it on submit.
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      {refCode ? <input type="hidden" name="ref" value={refCode} /> : null}
      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state.message ? <p className="text-sm text-muted">{state.message}</p> : null}
      {mode === "signup" ? (
        <label className="block text-sm font-medium">
          Name
          <input name="name" required autoComplete="name" className={`${textInput} mt-1`} />
        </label>
      ) : null}
      <label className="block text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={`${textInput} mt-1`}
        />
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
        {mode === "signup" ? <span className="mt-1 block text-xs font-normal text-muted">At least 8 characters.</span> : null}
      </label>
      <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
        {pending ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
      </button>
      {mode === "signin" ? (
        <>
          <p className="text-sm">
            <Link href="/forgot-password" className="font-medium text-rose">
              Forgot password?
            </Link>
          </p>
          <p className="text-sm text-muted">
            New here? <Link href="/signup" className="font-medium text-rose">Create an account</Link>
          </p>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            By creating an account you agree to the{" "}
            <Link href="/terms" className="font-medium text-rose">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="font-medium text-rose">
              Privacy Policy
            </Link>
            .
          </p>
          <p className="text-sm text-muted">
            Already have an account? <Link href="/signin" className="font-medium text-rose">Sign in</Link>
          </p>
        </>
      )}
    </form>
  );
}
