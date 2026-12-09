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
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <SignUpContent searchParams={searchParams} />
    </Suspense>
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
