import { releaseExpiredHolds } from "@/lib/holds";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  // Fail closed in production: if the secret is unset, refuse to run
  // rather than letting anyone who finds the path trigger a hold release.
  // (Locally the secret is usually unset, so the sweep still runs there.)
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return Response.json({ ok: false, error: "Cron secret is not configured" }, { status: 500 });
    }
  } else {
    // Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` when the
    // secret is configured in the project settings.
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    await releaseExpiredHolds();
  } catch (error) {
    console.error("release-holds cron failed:", error);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true });
}
