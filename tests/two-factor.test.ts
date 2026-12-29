import assert from "node:assert/strict";
import test from "node:test";
import {
  base32Encode, createRecoveryCodes, decryptTwoFactorSecret, encryptTwoFactorSecret, matchTotp, otpauthUri, parseTwoFactorCode, totpCode, totpStep, twoFactorKey,
  isTwoFactorRequiredForSchool,
} from "../src/lib/two-factor-core.ts";

const secret = Buffer.from("12345678901234567890");

test("codes follow RFC 6238 (LMS-189)", () => {
  // Appendix B, SHA-1, last six digits.
  for (const [seconds, code] of [[59, "287082"], [1111111109, "081804"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]] as const) {
    assert.equal(totpCode(secret, totpStep(new Date(seconds * 1000))), code);
  }
  assert.equal(base32Encode(secret), "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(base32Encode(Buffer.from("foobar")), "MZXW6YTBOI");
});

test("a code is accepted one step early or late, not further", () => {
  const now = new Date(1111111109 * 1000);
  const step = totpStep(now);
  for (const offset of [-1, 0, 1]) assert.equal(matchTotp(secret, totpCode(secret, step + offset), now), step + offset);
  for (const offset of [-2, 2]) assert.equal(matchTotp(secret, totpCode(secret, step + offset), now), null);
});

test("codes are read with spaces and dashes; recovery codes only leave as hashes", () => {
  assert.deepEqual(parseTwoFactorCode("123 456"), { kind: "totp", code: "123456" });
  const { codes, hashes } = createRecoveryCodes();
  assert.equal(new Set(codes).size, 8);
  assert.match(codes[0]!, /^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
  assert.deepEqual(parseTwoFactorCode(codes[0]!.toLowerCase()), { kind: "recovery", hash: hashes[0] });
  for (const value of [null, 123456, "", "12345", "1234567", "x".repeat(41)]) assert.equal(parseTwoFactorCode(value), null);
});

test("a school without a choice requires the second step only in production", () => {
  const cases: [boolean | null, boolean, boolean][] = [[null, true, true], [null, false, false], [false, true, false], [true, false, true]];
  for (const [choice, production, expected] of cases) assert.equal(isTwoFactorRequiredForSchool(choice, production), expected);
});

test("the stored secret is encrypted for one user and one key", () => {
  const key = twoFactorKey({ production: true, secret: "k".repeat(32) });
  const stored = encryptTwoFactorSecret(secret, key, "user-1");
  assert.equal(stored.includes(secret.toString("base64url")), false);
  assert.deepEqual(decryptTwoFactorSecret(stored, key, "user-1"), secret);
  assert.throws(() => decryptTwoFactorSecret(stored, key, "user-2"));
  assert.throws(() => decryptTwoFactorSecret(stored, twoFactorKey({ production: true, secret: "x".repeat(32) }), "user-1"));
  assert.throws(() => twoFactorKey({ production: true, secret: "short" }));
  assert.match(otpauthUri(secret, "a+b@example.test"), /^otpauth:\/\/totp\/Kademe%3Aa%2Bb%40example\.test\?secret=GEZ/);
});
