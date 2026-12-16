/**
 * LMS-155: security headers. Used by next.config.ts and checked by tests/unit/security-headers.test.ts.
 * No external hosts: fonts are self-hosted by next/font, uploads are served from our own API.
 */
type Header = { key: string; value: string };
type Options = { production: boolean };

/** Headers for every response, pages and API alike. */
export function sharedSecurityHeaders({ production }: Options): Header[] {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // ZAP 16-12: other sites may not embed our responses (private files, screenshots, API data).
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
    // HSTS only in production: a local http server must stay reachable.
    ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
  ];
}

/**
 * Content-Security-Policy for pages. Next.js injects inline scripts for hydration, so scripts
 * need 'unsafe-inline' without a per-request nonce; the policy still blocks every foreign host,
 * plugins, framing, <base> hijacking and form posts to other sites.
 */
export function contentSecurityPolicy({ production }: Options): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${production ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self'${production ? "" : " ws: wss:"}`,
    "object-src 'none'",
    "frame-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(production ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function pageSecurityHeaders(options: Options): Header[] {
  return [{ key: "Content-Security-Policy", value: contentSecurityPolicy(options) }];
}

/** For uploaded images and videos: shown as a file, never run as a page. */
export const uploadedMediaPolicy = "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox";
