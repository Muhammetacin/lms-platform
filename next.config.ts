import type { NextConfig } from "next";
import { pageSecurityHeaders, sharedSecurityHeaders } from "./src/lib/security-headers";

const production = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  // ZAP-scan 15-12-2026 (SA-10): do not announce the framework in an X-Powered-By header.
  poweredByHeader: false,
  // Next.js 16.5 puts a role="status" "Rendering..." badge in the dev indicator, which the
  // browser tests (and screen readers in dev) mistake for the page's own status message.
  devIndicators: false,
  // LMS-155: security headers on every response; the page policy (CSP) on pages only,
  // because file and API routes set their own, stricter policy.
  async headers() {
    return [
      { source: "/:path*", headers: sharedSecurityHeaders({ production }) },
      { source: "/((?!api/).*)", headers: pageSecurityHeaders({ production }) },
    ];
  },
};

export default nextConfig;
