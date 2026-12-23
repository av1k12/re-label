import { NextRequest, NextResponse } from "next/server";

// The site's Content-Security-Policy lives here, not in next.config.ts,
// because it needs a fresh random nonce on every request. Next.js applies
// the `x-nonce` request header to the inline scripts it streams (the
// Suspense/streaming runtime and flight data), so those scripts are allowed
// by the CSP. A static CSP without a nonce blocks Next's own inline scripts
// and the whole dynamic site stays on its loading skeletons forever.
export function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://va.vercel-scripts.com`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://*.supabase.co",
    "connect-src 'self' https://*.supabase.co",
    "font-src 'self' data:",
    "frame-ancestors 'self'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
    },
  ],
};
