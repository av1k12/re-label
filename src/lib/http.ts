import { headers } from "next/headers";

export function isRedirectError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

export function safeCallbackPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export function readParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
) {
  const value = params[key];
  return typeof value === "string" ? value : "";
}

export async function getOrigin() {
  // Trust the configured canonical origin first. In production AUTH_URL
  // must be set: falling back to request Host headers would let an
  // attacker put their own domain in password-reset and verification
  // links, so fail closed instead of guessing.
  if (process.env.AUTH_URL) return process.env.AUTH_URL;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_URL is not configured");
  }
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  return "http://localhost:3000";
}

// Only absolute https: URLs are safe to render as links. Anything else
// (javascript:, data:, relative paths, garbage) is rendered as plain text.
export function isHttpsUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
