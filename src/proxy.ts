import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS") {
    return NextResponse.json({ error: "invalid_organization_context" }, {
      status: 403, headers: { "Cache-Control": "no-store" },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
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
