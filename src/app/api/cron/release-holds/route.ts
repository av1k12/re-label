import { releaseExpiredHolds } from "@/lib/holds";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    // Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` when the
    // secret is configured in the project settings.
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }
  // NOTE: if CRON_SECRET is unset, this route is unauthenticated — anyone
  // who finds the path can trigger a hold release. That is harmless (it
  // only expires holds that are already past due), but set CRON_SECRET in
  // production so the endpoint is not publicly triggerable.

  try {
    await releaseExpiredHolds();
  } catch (error) {
    console.error("release-holds cron failed:", error);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true });
}
