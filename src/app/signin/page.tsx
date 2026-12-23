import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CredentialsForm } from "@/components/CredentialsForm";
import { readParam, safeCallbackPath } from "@/lib/http";
import { currentUser } from "@/lib/session";

export const metadata = { title: "Sign in" };

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<AuthCardSkeleton />}>
      <SignInContent searchParams={searchParams} />
    </Suspense>
  );
}

function AuthCardSkeleton() {
  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6" aria-hidden="true">
      <div className="h-8 w-32 animate-pulse rounded bg-line" />
      <div className="mt-5 space-y-4">
        <div className="h-11 animate-pulse rounded-md bg-line" />
        <div className="h-11 animate-pulse rounded-md bg-line" />
        <div className="h-11 animate-pulse rounded-full bg-line" />
      </div>
    </div>
  );
}

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const user = await currentUser();
  const params = await searchParams;
  const callbackUrl = safeCallbackPath(readParam(params, "callbackUrl") || "/");
  const reset = readParam(params, "reset") === "1";
  if (user) redirect(callbackUrl);

  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      {reset ? (
        <p className="mt-2 text-sm text-muted">Your password was reset. Sign in with your new password.</p>
      ) : null}
      <div className="mt-5">
        <CredentialsForm mode="signin" callbackUrl={callbackUrl} />
      </div>
      <p className="mt-6 text-sm text-muted">One account can buy and sell.</p>
    </div>
  );
}
