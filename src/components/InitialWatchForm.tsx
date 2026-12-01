"use client";

import Link from "next/link";
import { useActionState } from "react";
import { watchInitials, type WatchState } from "@/lib/actions/initial-watches";
import { primaryButton } from "@/lib/styles";

const initialState: WatchState = { error: null, saved: false };

export function InitialWatchForm({
  initials,
  signedIn,
  callbackPath,
}: {
  initials: string;
  signedIn: boolean;
  callbackPath: string;
}) {
  const [state, action, pending] = useActionState(watchInitials, initialState);

  if (state.saved) {
    return <p className="text-lg font-semibold">We'll email you when {initials} shows up.</p>;
  }

  if (!signedIn) {
    return (
      <div>
        <p className="text-lg font-semibold">Nothing for {initials} yet</p>
        <p className="mt-2 text-sm text-muted">Sign in and we'll email your account when it shows up.</p>
        <Link
          href={`/signin?callbackUrl=${encodeURIComponent(callbackPath)}`}
          className={`${primaryButton} mt-6`}
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <p className="text-lg font-semibold">Nothing for {initials} yet</p>
      <form action={action} className="mx-auto mt-6 max-w-sm text-left">
        <input type="hidden" name="initials" value={initials} />
        {state.error ? <p className="mb-3 text-sm text-danger">{state.error}</p> : null}
        <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
          {pending ? "Saving…" : "Email me"}
        </button>
      </form>
    </div>
  );
}
