import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { readParam } from "@/lib/http";

export const metadata: Metadata = { title: "Unsubscribe" };

export default function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Unsubscribe searchParams={searchParams} />
    </Suspense>
  );
}

async function Unsubscribe({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const token = readParam(params, "token");
  const watch = token
    ? await prisma.initialWatch.findUnique({ where: { token } })
    : null;
  if (watch) {
    await prisma.initialWatch.delete({ where: { id: watch.id } });
  }

  return (
    <article className="mx-auto max-w-lg rounded-lg border border-line bg-white p-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {watch ? `You won't get emails for ${watch.initials}` : "This alert is already stopped"}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {watch
          ? "We deleted that initials alert."
          : "The link is missing, or the alert was already removed."}
      </p>
      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-rose">
        Back to the shop
      </Link>
    </article>
  );
}
