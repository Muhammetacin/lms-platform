import { NextResponse, type NextRequest } from "next/server";
import { parseLoginDestination } from "@/lib/login-destination";

export function proxy(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/api/")) return rememberRequestedPage(request);
  if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS") {
    return NextResponse.json({ error: "invalid_organization_context" }, {
      status: 403, headers: { "Cache-Control": "no-store" },
    });
  }
  return NextResponse.next();
}

/** Niet aangemeld: onthoud de gevraagde pagina. De pagina zelf controleert de sessie en de rechten. */
function rememberRequestedPage(request: NextRequest) {
  const signedIn = request.cookies.has("__Host-lms_session") || request.cookies.has("lms_session");
  const destination = parseLoginDestination(request.nextUrl.pathname + request.nextUrl.search);
  if (signedIn || request.method !== "GET" || !destination) return NextResponse.next();
  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = new URLSearchParams({ next: destination }).toString();
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/learn/:path+",
    "/admin/:path+",
    {
      source: "/api/organizations/:path*",
      has: [{ type: "cookie", key: "lms_organization" }],
      missing: [{ type: "header", key: "x-lms-organization" }],
    },
    {
      source: "/api/learn/:path*",
      has: [{ type: "cookie", key: "lms_organization" }],
      missing: [{ type: "header", key: "x-lms-organization" }],
    },
    {
      source: "/api/feedback/:path*",
      has: [{ type: "cookie", key: "lms_organization" }],
      missing: [{ type: "header", key: "x-lms-organization" }],
    },
    {
      source: "/api/feedback",
      has: [{ type: "cookie", key: "lms_organization" }],
      missing: [{ type: "header", key: "x-lms-organization" }],
    },
    {
      source: "/api/courses/:path*",
      has: [{ type: "cookie", key: "lms_organization" }],
      missing: [{ type: "header", key: "x-lms-organization" }],
    },
  ],
};
