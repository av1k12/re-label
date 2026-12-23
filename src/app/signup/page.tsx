import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CredentialsForm } from "@/components/CredentialsForm";
import { readParam, safeCallbackPath } from "@/lib/http";
import { currentUser } from "@/lib/session";

export const metadata = { title: "Create account" };

export default function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<AuthCardSkeleton />}>
      <SignUpContent searchParams={searchParams} />
    </Suspense>
  );
}

function AuthCardSkeleton() {
  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6" aria-hidden="true">
      <div className="h-8 w-48 animate-pulse rounded bg-line" />
      <div className="mt-2 h-4 w-64 animate-pulse rounded bg-line" />
      <div className="mt-5 space-y-4">
        <div className="h-11 animate-pulse rounded-md bg-line" />
        <div className="h-11 animate-pulse rounded-md bg-line" />
        <div className="h-11 animate-pulse rounded-md bg-line" />
        <div className="h-11 animate-pulse rounded-full bg-line" />
      </div>
    </div>
  );
}

async function SignUpContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const user = await currentUser();
  const params = await searchParams;
  const callbackUrl = safeCallbackPath(readParam(params, "callbackUrl") || "/");
  const refCode = readParam(params, "ref").trim().toUpperCase();
  if (user) redirect(callbackUrl);

  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-white p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Create account</h1>
      <p className="mt-2 text-sm text-muted">One account can buy and sell.</p>
      {refCode ? <p className="mt-2 text-sm text-muted">You were invited with code {refCode}. Your friend ships free.</p> : null}
      <div className="mt-5">
        <CredentialsForm mode="signup" callbackUrl={callbackUrl} refCode={refCode} />
      </div>
    </div>
  );
}
