import assert from "node:assert/strict";
import test from "node:test";
import { LOGIN_ACCOUNT_LIMIT, LOGIN_SOURCE_LIMIT, withLoginRateLimit, type LoginRateLimiter } from "../src/lib/login-rate-limit.ts";
import {
  getUserForSessionToken,
  hashPassword,
  hashSessionToken,
  invalidateSessionToken,
  isTrustedAuthRequest,
  loginWithCredentials,
  parseLoginCredentials,
  provisionPasswordCredential,
  readJsonBody,
  renewSessionToken,
  SESSION_MAX_SECONDS,
  SESSION_TTL_SECONDS,
  verifyPassword,
  type AuthStore,
  type AuthenticatedUser,
  type CredentialRecord,
  type SessionRecord,
} from "../src/lib/auth-core.ts";

const user: AuthenticatedUser = {
  id: "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef",
  email: "learner@example.com",
  name: "A Learner",
};
const password = "correct horse battery staple";

class MemoryAuthStore implements AuthStore {
  credential: CredentialRecord | null = null;
  sessions = new Map<string, SessionRecord>();

  async findCredentialByEmail(email: string) {
    return this.credential?.user.email === email ? this.credential : null;
  }

  async createPasswordCredential(userId: string, passwordHash: string) {
    assert.equal(userId, user.id);
    this.credential = { user, passwordHash };
  }

  async createSession(userId: string, tokenHash: string, expiresAt: Date) {
    assert.equal(userId, user.id);
    this.sessions.set(tokenHash, { user, expiresAt });
  }

  async findSession(tokenHash: string) {
    return this.sessions.get(tokenHash) ?? null;
  }

  async deleteSession(tokenHash: string) {
    this.sessions.delete(tokenHash);
  }
}

test("validates login input and trims email without changing its case", () => {
  assert.deepEqual(
    parseLoginCredentials({ email: "  Learner@Example.com ", password }),
    { email: "Learner@Example.com", password },
  );
  assert.equal(parseLoginCredentials(null), null);
  assert.equal(parseLoginCredentials({ email: "", password }), null);
  assert.equal(parseLoginCredentials({ email: "learner@example.com", password: "" }), null);
  assert.equal(parseLoginCredentials({ email: "not-an-email", password }), null);
  assert.equal(parseLoginCredentials({ email: "learner@example.com", password: "x".repeat(1025) }), null);
});

test("password hashes use scrypt and verify without exposing the password", async () => {
  const encoded = await hashPassword(password);
  assert.match(encoded, /^scrypt-v1\$32768\$8\$1\$/);
  assert.equal(encoded.includes(password), false);
  assert.equal(await verifyPassword(password, encoded), true);
  assert.equal(await verifyPassword("incorrect password", encoded), false);
  assert.equal(await verifyPassword(password, "invalid-hash"), false);
  await assert.rejects(hashPassword("short"), /credential policy/);
});

test("trusted credential provisioning stores only the password hash", async () => {
  const store = new MemoryAuthStore();
  await provisionPasswordCredential(user.id, password, store);
  assert.ok(store.credential);
  assert.notEqual(store.credential.passwordHash, password);
  assert.equal(await verifyPassword(password, store.credential.passwordHash), true);
});

test("unknown accounts and wrong passwords have the same safe failure", async () => {
  const store = new MemoryAuthStore();
  await provisionPasswordCredential(user.id, password, store);

  const wrongPassword = await loginWithCredentials(
    { email: user.email, password: "a different password" },
    store,
  );
  const unknownAccount = await loginWithCredentials(
    { email: "unknown@example.com", password },
    store,
  );

  assert.equal(wrongPassword, null);
  assert.equal(unknownAccount, null);
  assert.equal(store.sessions.size, 0);
});

test("login creates a hashed, expiring session and returns only safe identity fields", async () => {
  const store = new MemoryAuthStore();
  await provisionPasswordCredential(user.id, password, store);
  const now = new Date("2026-10-04T10:00:00.000Z");

  const result = await loginWithCredentials({ email: user.email, password }, store, now);
  assert.ok(result);
  assert.deepEqual(result.user, user);
  assert.deepEqual(Object.keys(result.user).sort(), ["email", "id", "name"]);
  assert.equal(result.expiresAt.getTime(), now.getTime() + SESSION_TTL_SECONDS * 1000);
  assert.equal(result.sessionToken.length, 43);
  assert.equal(store.sessions.has(result.sessionToken), false);
  assert.equal(store.sessions.has(hashSessionToken(result.sessionToken)), true);
  assert.equal(JSON.stringify(result.user).includes("passwordHash"), false);

  assert.deepEqual(await getUserForSessionToken(result.sessionToken, store, now), user);
  assert.equal(
    await getUserForSessionToken(result.sessionToken, store, result.expiresAt),
    null,
  );
  assert.equal(await getUserForSessionToken("malformed", store, now), null);

  await invalidateSessionToken(result.sessionToken, store);
  assert.equal(await getUserForSessionToken(result.sessionToken, store, now), null);
  assert.equal(store.sessions.size, 0);
});

test("rejects malformed and oversized request bodies safely", async () => {
  const malformed = new Request("https://lms.example/api/auth/login", {
    method: "POST",
    body: "{invalid",
  });
  assert.equal(await readJsonBody(malformed), null);

  const oversized = new Request("https://lms.example/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "a".repeat(9000) }),
  });
  assert.equal(await readJsonBody(oversized), null);
});

test("requires same-origin and the endpoint's expected media type for cookie-authenticated mutations", () => {
  const previousUrl = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://lms.example/";
  try {
    const accepted = new Request("https://lms.example/api/auth/logout", {
      method: "POST",
      headers: {
        origin: "https://lms.example",
        "content-type": "application/json; charset=utf-8",
      },
      body: "{}",
    });
    const crossOrigin = new Request("https://lms.example/api/auth/logout", {
      method: "POST",
      headers: {
        origin: "https://attacker.example",
        "content-type": "application/json",
      },
      body: "{}",
    });
    const formPost = new Request("https://lms.example/api/auth/logout", {
      method: "POST",
      headers: {
        origin: "https://lms.example",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "x=1",
    });
    const multipartPost = new Request("https://lms.example/api/organizations/employees/import", {
      method: "POST",
      headers: {
        origin: "https://lms.example",
        "content-type": "multipart/form-data; boundary=employee-import",
      },
      body: "--employee-import--\r\n",
    });

    assert.equal(isTrustedAuthRequest(accepted), true);
    assert.equal(isTrustedAuthRequest(crossOrigin), false);
    assert.equal(isTrustedAuthRequest(formPost), false);
    assert.equal(isTrustedAuthRequest(multipartPost), false);
    assert.equal(isTrustedAuthRequest(multipartPost, "multipart/form-data"), true);
    assert.equal(isTrustedAuthRequest(accepted, "multipart/form-data"), false);
  } finally {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previousUrl;
  }
});

test("only failed sign-ins count towards the account and network limits (LMS-187)", async () => {
  const counts = new Map<string, number>();
  const window = new Date("2026-12-22T10:05:00Z");
  const limiter: LoginRateLimiter = {
    async reserve(key, limit) {
      const count = counts.get(key) ?? 0;
      if (count >= limit) return null;
      counts.set(key, count + 1);
      return window;
    },
    async release(key) { counts.set(key, counts.get(key)! - 1); },
  };
  const good = async () => "user";
  const bad = async () => null;
  // A school with more pupils than the network limit signs in from one address.
  for (let pupil = 0; pupil < LOGIN_SOURCE_LIMIT * 2; pupil += 1) {
    assert.deepEqual(await withLoginRateLimit(limiter, { account: `pupil-${pupil}`, source: "school" }, good), { limited: false, result: "user" });
  }
  assert.equal(counts.get("school"), 0);
  // One account stays protected after ten wrong passwords, also for the right password.
  for (let index = 0; index < LOGIN_ACCOUNT_LIMIT; index += 1) await withLoginRateLimit(limiter, { account: "victim", source: "school" }, bad);
  assert.deepEqual(await withLoginRateLimit(limiter, { account: "victim", source: "school" }, good), { limited: true });
  // Guessing many accounts from one address still ends at the network limit.
  let attempts = 0;
  while (!(await withLoginRateLimit(limiter, { account: `guess-${attempts}`, source: "school" }, bad)).limited) attempts += 1;
  assert.ok(attempts > 0 && attempts <= LOGIN_SOURCE_LIMIT - LOGIN_ACCOUNT_LIMIT);
  assert.equal((await withLoginRateLimit(limiter, { account: "other", source: "home" }, good)).limited, false);
  // A failing release never blocks the sign-in, and a crash during the attempt keeps the reservation.
  let reported = 0;
  const broken = { ...limiter, release: async () => { throw new Error("db"); } };
  assert.deepEqual(await withLoginRateLimit(broken, { account: "a" }, good, () => { reported += 1; }), { limited: false, result: "user" });
  assert.equal(reported, 1);
  await assert.rejects(withLoginRateLimit(limiter, { account: "crash" }, async () => { throw new Error("db"); }));
  assert.equal(counts.get("crash"), 1);
});

test("an active session is extended, up to 30 days after signing in (LMS-188)", async () => {
  const day = 24 * 60 * 60 * 1000;
  const start = new Date("2026-12-22T10:00:00Z");
  const token = "a".repeat(43);
  let session: { createdAt: Date; expiresAt: Date } | null = { createdAt: start, expiresAt: new Date(start.getTime() + SESSION_TTL_SECONDS * 1000) };
  const store = {
    async findSessionDates(hash: string) { return hash === hashSessionToken(token) ? session : null; },
    async extendSession(_hash: string, expiresAt: Date) { if (!session) return false; session = { ...session, expiresAt }; return true; },
  };
  const at = (days: number) => new Date(start.getTime() + days * day);
  assert.equal((await renewSessionToken(token, store, at(0.5)))?.renewed, false, "not on every page");
  assert.deepEqual(await renewSessionToken(token, store, at(6)), { expiresAt: at(13), renewed: true });
  for (let days = 8; days < 30; days += 4) await renewSessionToken(token, store, at(days));
  assert.equal(session!.expiresAt.getTime(), start.getTime() + SESSION_MAX_SECONDS * 1000);
  assert.equal(await renewSessionToken(token, store, at(30)), null, "an expired session never comes back");
  assert.equal(await renewSessionToken("short", store, at(1)), null);
  session = { createdAt: start, expiresAt: at(7) };
  assert.equal(await renewSessionToken(token, { ...store, extendSession: async () => false }, at(3)), null, "signed out meanwhile");
});
