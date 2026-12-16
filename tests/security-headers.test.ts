import assert from "node:assert/strict";
import test from "node:test";
import {
  contentSecurityPolicy,
  pageSecurityHeaders,
  sharedSecurityHeaders,
  uploadedMediaPolicy,
} from "../src/lib/security-headers.ts";

const keys = (headers: { key: string }[]) => headers.map(({ key }) => key);

test("every response forbids framing, sniffing and leaking the full referrer", () => {
  const headers = Object.fromEntries(sharedSecurityHeaders({ production: false }).map(({ key, value }) => [key, value]));
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.match(headers["Permissions-Policy"], /camera=\(\)/);
  assert.equal(headers["Cross-Origin-Opener-Policy"], "same-origin");
  assert.equal(headers["Cross-Origin-Resource-Policy"], "same-origin");
});

test("HSTS is sent in production only", () => {
  assert.ok(!keys(sharedSecurityHeaders({ production: false })).includes("Strict-Transport-Security"));
  const hsts = sharedSecurityHeaders({ production: true }).find(({ key }) => key === "Strict-Transport-Security");
  assert.equal(hsts?.value, "max-age=31536000; includeSubDomains");
});

test("the page policy allows only our own origin and blocks framing and plugins", () => {
  const policy = contentSecurityPolicy({ production: true });
  for (const directive of [
    "default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
    "frame-ancestors 'none'", "font-src 'self'", "connect-src 'self'", "upgrade-insecure-requests",
  ]) assert.ok(policy.includes(directive), directive);
  assert.ok(!policy.includes("unsafe-eval"), "no eval in production");
  assert.ok(!/https?:/.test(policy), "no external hosts");
  assert.deepEqual(keys(pageSecurityHeaders({ production: true })), ["Content-Security-Policy"]);
});

test("development keeps eval and hot reload working and stays on http", () => {
  const policy = contentSecurityPolicy({ production: false });
  assert.ok(policy.includes("'unsafe-eval'"));
  assert.ok(policy.includes("ws:"));
  assert.ok(!policy.includes("upgrade-insecure-requests"));
});

test("uploaded media is sandboxed", () => {
  assert.ok(uploadedMediaPolicy.includes("sandbox"));
  assert.ok(uploadedMediaPolicy.startsWith("default-src 'none'"));
});
