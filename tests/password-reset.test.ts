import assert from "node:assert/strict";
import test from "node:test";
import {
  createPasswordResetTokenHandlers, hashResetToken, parseResetEmail, PASSWORD_RESET_TTL_MS, resetPageUrl, resetStatus,
  sendResetLink, type PasswordResetDelivery, type PasswordResetStore, type ResetStatus,
} from "../src/lib/password-reset-core.ts";
import { createPasswordResetEmail } from "../src/lib/password-reset-email.ts";

const now = new Date("2026-12-15T08:00:00.000Z");
const target = { userId: "0b5e1f7e-2c1b-4d7a-9d43-5d2a8f8f1a11", email: "leerling@example.test" };

class MemoryStore implements PasswordResetStore {
  tokens = new Map<string, { userId: string; expiresAt: Date; consumedAt: Date | null }>();
  passwords = new Map<string, string>();
  sessionsEnded: string[] = [];
  sent: string[] = [];
  async findTargetByEmail(email: string) { return email === target.email ? target : null; }
  async findTargetByMembership() { return target; }
  async createToken(userId: string, tokenHash: string, expiresAt: Date, at: Date) {
    for (const token of this.tokens.values()) if (token.userId === userId && !token.consumedAt) token.consumedAt = at;
    this.tokens.set(tokenHash, { userId, expiresAt, consumedAt: null });
  }
  async removeToken(tokenHash: string) { this.tokens.delete(tokenHash); }
  async findToken(tokenHash: string) { return this.tokens.get(tokenHash) ?? null; }
  async complete(tokenHash: string, passwordHash: string, at: Date): Promise<ResetStatus> {
    const token = this.tokens.get(tokenHash) ?? null;
    const status = resetStatus(token, at);
    if (!token || status !== "valid") return status;
    token.consumedAt = at;
    this.passwords.set(token.userId, passwordHash);
    this.sessionsEnded.push(token.userId);
    return "valid";
  }
  async recordSent(_organizationId: string, _actor: string, membershipId: string) { this.sent.push(membershipId); }
}

function mailbox(fail = false) {
  const links: string[] = [];
  const delivery: PasswordResetDelivery = {
    available: true,
    async send(email, url) {
      if (fail) throw new Error("provider down");
      assert.equal(email, target.email);
      links.push(url);
    },
  };
  return { links, delivery };
}

const tokenOf = (link: string) => new URLSearchParams(new URL(link).hash.slice(1)).get("token")!;
const post = (body: unknown, origin = "https://kademe.example.test") => new Request("https://kademe.example.test/api", {
  method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body),
});
const handlers = (store: PasswordResetStore, at = now) => createPasswordResetTokenHandlers({
  store, now: () => at,
  isTrustedRequest: (request) => request.headers.get("origin") === "https://kademe.example.test",
  readBody: (request) => request.json(),
});

test("a reset link is sent to the reset page, with the token only in the fragment", async () => {
  const store = new MemoryStore();
  const { links, delivery } = mailbox();
  assert.equal(await sendResetLink(target, store, delivery, "https://kademe.example.test", now), "sent");
  const link = new URL(links[0]!);
  assert.equal(link.origin + link.pathname, "https://kademe.example.test/auth/reset-password");
  assert.equal(link.search, "");
  const stored = store.tokens.get(hashResetToken(tokenOf(links[0]!)))!;
  assert.equal(stored.expiresAt.getTime() - now.getTime(), PASSWORD_RESET_TTL_MS);
  assert.ok(![...store.tokens.keys()].includes(tokenOf(links[0]!)), "only the hash is stored");
});

test("a new link invalidates the older one, and a failed mail removes its link", async () => {
  const store = new MemoryStore();
  const { links, delivery } = mailbox();
  await sendResetLink(target, store, delivery, "https://kademe.example.test", now);
  await sendResetLink(target, store, delivery, "https://kademe.example.test", now);
  assert.equal(resetStatus(await store.findToken(hashResetToken(tokenOf(links[0]!))), now), "used");
  assert.equal(resetStatus(await store.findToken(hashResetToken(tokenOf(links[1]!))), now), "valid");
  const failing = mailbox(true);
  const before = store.tokens.size;
  assert.equal(await sendResetLink(target, store, failing.delivery, "https://kademe.example.test", now), "delivery_failed");
  assert.equal(store.tokens.size, before);
});

test("no link without https or a configured mail service", async () => {
  const store = new MemoryStore();
  assert.equal(resetPageUrl("http://kademe.example.test"), null);
  assert.ok(resetPageUrl("http://localhost:3000"));
  assert.equal(await sendResetLink(target, store, { available: false, send: async () => {} }, "https://kademe.example.test", now), "unavailable");
});

test("the link works once, within the hour, with a valid new password", async () => {
  const store = new MemoryStore();
  const { links, delivery } = mailbox();
  await sendResetLink(target, store, delivery, "https://kademe.example.test", now);
  const token = tokenOf(links[0]!);
  const password = "een-nieuw-sterk-wachtwoord";
  const api = handlers(store);
  assert.equal((await api.VALIDATE(post({ token }))).status, 200);
  assert.equal((await api.COMPLETE(post({ token, password, confirmPassword: "iets-anders-123" }))).status, 400);
  assert.equal((await api.COMPLETE(post({ token, password: "kort", confirmPassword: "kort" }))).status, 400);
  assert.equal((await api.COMPLETE(post({ token, password, confirmPassword: password }, "https://evil.example")))
    .status, 403);
  assert.equal((await api.COMPLETE(post({ token, password, confirmPassword: password }))).status, 200);
  assert.ok(store.passwords.get(target.userId)?.startsWith("scrypt-v1$"));
  assert.deepEqual(store.sessionsEnded, [target.userId]);
  const again = await api.COMPLETE(post({ token, password, confirmPassword: password }));
  assert.equal(again.status, 410);
  assert.deepEqual(await again.json(), { error: "reset_already_used" });
});

test("an expired or unknown link is refused", async () => {
  const store = new MemoryStore();
  const { links, delivery } = mailbox();
  await sendResetLink(target, store, delivery, "https://kademe.example.test", now);
  const late = handlers(store, new Date(now.getTime() + PASSWORD_RESET_TTL_MS));
  const expired = await late.VALIDATE(post({ token: tokenOf(links[0]!) }));
  assert.equal(expired.status, 410);
  assert.deepEqual(await expired.json(), { error: "reset_expired" });
  const unknown = await handlers(store).VALIDATE(post({ token: "A".repeat(43) }));
  assert.equal(unknown.status, 400);
  assert.equal((await handlers(store).VALIDATE(post({ token: "short" }))).status, 400);
});

test("the request accepts exactly one e-mail field", () => {
  assert.equal(parseResetEmail({ email: " Leerling@Example.test " }), "leerling@example.test");
  assert.equal(parseResetEmail({ email: "no-at-sign" }), null);
  assert.equal(parseResetEmail({ email: "a@b.c", extra: true }), null);
});

test("the reset mail follows the given languages and escapes the link", () => {
  const url = "https://kademe.example.test/auth/reset-password#token=a&b";
  const nl = createPasswordResetEmail(target.email, url, ["nl"]);
  const tr = createPasswordResetEmail(target.email, url, ["tr"]);
  assert.equal(nl.subject, "Nieuw wachtwoord voor Kademe");
  assert.equal(tr.subject, "Kademe için yeni parola");
  for (const body of [nl.text, nl.html]) { assert.match(body, /1 uur/); assert.doesNotMatch(body, /parola|Düğme/); }
  for (const body of [tr.text, tr.html]) { assert.match(body, /1 saat/); assert.doesNotMatch(body, /wachtwoord|knop/); }
  assert.match(nl.html, /#token=a&amp;b/);

  const both = createPasswordResetEmail(target.email, url, ["nl", "tr"]);
  assert.equal(both.subject, "Nieuw wachtwoord voor Kademe / Kademe için yeni parola");
  for (const body of [both.text, both.html]) assert.ok(body.indexOf("Je hebt gevraagd") < body.indexOf("Kademe için yeni bir"));
});
