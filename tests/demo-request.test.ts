import assert from "node:assert/strict";
import test from "node:test";
import { createBrevoEmailProvider } from "../src/lib/brevo-email-provider.ts";
import {
  answerDemoRequestPreflight, createDemoRequestEmail, handleDemoRequest, parseDemoRequest, readWebsiteOrigin,
} from "../src/lib/demo-request-core.ts";
import type { TransactionalEmail } from "../src/lib/email-delivery-core.ts";

const origin = "https://www.example.test";
const settings = { origin, recipient: "contact@example.test", emailAvailable: true };
const valid = { name: "Ayşe Yılmaz", school: "Weekendschool <Test>", email: "ayse@example.test", phone: "", size: "300", language: "tr" };

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://app.example.test/api/demo-request", {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function dependencies(overrides: Partial<Parameters<typeof handleDemoRequest>[1]> = {}) {
  const sent: TransactionalEmail[] = [];
  return { sent, options: { settings, reserve: async () => true, send: async (email: TransactionalEmail) => { sent.push(email); }, ...overrides } };
}

test("a complete request becomes one mail to Kademe that can be answered directly", async () => {
  const { sent, options } = dependencies();
  const response = await handleDemoRequest(post(valid), options);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.to, "contact@example.test");
  assert.equal(sent[0]!.replyTo, "ayse@example.test");
  assert.match(sent[0]!.text, /Aantal leerlingen: 151 tot 300\nTaal van de demo: Turks/);
  assert.match(sent[0]!.text, /Telefoon of WhatsApp: Niet ingevuld/);
  assert.match(sent[0]!.html, /Weekendschool &lt;Test&gt;/);
  assert.doesNotMatch(sent[0]!.html, /<Test>/);
});

test("missing, unknown or multi-line values are refused", () => {
  assert.ok(parseDemoRequest(valid));
  assert.ok(parseDemoRequest({ ...valid, phone: undefined }));
  for (const change of [
    { name: " " }, { school: "" }, { email: "geen-adres" }, { email: "a@b.test, c@d.test" }, { size: "" }, { size: "toString" }, { size: 300 },
    { language: "en" }, { name: "x".repeat(121) }, { school: "School\r\nBcc: x@y.test" }, { phone: 12 },
  ]) assert.equal(parseDemoRequest({ ...valid, ...change }), null, JSON.stringify(change));
  for (const input of [null, [], "tekst"]) assert.equal(parseDemoRequest(input), null);
});

test("only the website may send, and without settings the address does not exist", async () => {
  const { sent, options } = dependencies();
  assert.equal((await handleDemoRequest(post(valid, { origin: "https://evil.test" }), options)).status, 403);
  assert.equal((await handleDemoRequest(post(valid, { "content-type": "text/plain" }), options)).status, 415);
  assert.equal((await handleDemoRequest(post("{"), options)).status, 400);
  assert.equal((await handleDemoRequest(post({ ...valid, extra: "x".repeat(5000) }), options)).status, 400);
  for (const missing of [{ origin: null }, { recipient: null }]) {
    assert.equal((await handleDemoRequest(post(valid), { ...options, settings: { ...settings, ...missing } })).status, 404);
  }
  assert.equal(sent.length, 0);

  const preflight = (from: string) => answerDemoRequestPreflight(new Request("https://app.example.test/api/demo-request", { method: "OPTIONS", headers: { origin: from } }), settings);
  assert.equal(preflight(origin).status, 204);
  assert.equal(preflight(origin).headers.get("access-control-allow-headers"), "Content-Type");
  assert.equal(preflight("https://evil.test").status, 403);
  assert.equal(preflight("https://evil.test").headers.get("access-control-allow-origin"), null);
});

test("too many requests and failed mail are never reported as sent", async (context) => {
  context.mock.method(console, "error", () => {});
  const limited = dependencies({ reserve: async () => false });
  assert.equal((await handleDemoRequest(post(valid), limited.options)).status, 429);
  assert.equal(limited.sent.length, 0);
  const failing = dependencies({ send: async () => { throw new Error("provider"); } });
  assert.equal((await handleDemoRequest(post(valid), failing.options)).status, 503);
  const off = dependencies({ settings: { ...settings, emailAvailable: false } });
  assert.equal((await handleDemoRequest(post(valid), off.options)).status, 503);
});

test("the website origin is an https address", () => {
  assert.equal(readWebsiteOrigin("https://www.example.test/"), origin);
  assert.equal(readWebsiteOrigin("http://localhost:3300"), "http://localhost:3300");
  for (const value of [undefined, "", "www.example.test", "http://www.example.test"]) assert.equal(readWebsiteOrigin(value), null);
});

test("Brevo receives the applicant as the reply address, and only when there is one", async () => {
  const bodies: Record<string, unknown>[] = [];
  const provider = createBrevoEmailProvider({ apiKey: "k", senderEmail: "noreply@example.test", senderName: "Kademe" }, {
    fetchImplementation: async (_url, init) => { bodies.push(JSON.parse(String(init!.body))); return new Response(null, { status: 201 }); },
  });
  const email = createDemoRequestEmail(parseDemoRequest(valid)!, "contact@example.test");
  await provider.send(email);
  await provider.send({ ...email, replyTo: undefined });
  assert.deepEqual(bodies[0]!.replyTo, { email: "ayse@example.test" });
  assert.ok(!("replyTo" in bodies[1]!));
});
