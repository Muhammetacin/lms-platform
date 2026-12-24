import assert from "node:assert/strict";
import test from "node:test";
import {
  createBrevoEmailProvider,
  isBrevoEmailConfigured,
} from "../src/lib/brevo-email-provider.ts";
import { createEmployeeInvitationEmail } from "../src/lib/employee-invitation-email.ts";
import { EmailDeliveryError } from "../src/lib/email-delivery-core.ts";

const configuration = {
  apiKey: "test-api-key",
  senderEmail: "noreply@example.test",
  senderName: "Kademe",
};

test("Brevo configuration requires a private API key and valid verified-sender fields", () => {
  assert.equal(isBrevoEmailConfigured(configuration), true);
  assert.equal(isBrevoEmailConfigured({ ...configuration, apiKey: " " }), false);
  assert.equal(isBrevoEmailConfigured({ ...configuration, senderEmail: "not-an-email" }), false);
  assert.equal(isBrevoEmailConfigured({ ...configuration, senderName: "   " }), false);
});

const details = { schoolName: "Weekendschool Test", learnerName: "Leerling Eén" };

test("the invitation names the school and the learner in Dutch and Turkish (LMS-185)", () => {
  const url = `https://lms.example.test/auth/activate#token=${"A".repeat(43)}`;
  const email = createEmployeeInvitationEmail("<employee@example.test>", url, details, ["tr", "nl"]);
  assert.equal(email.to, "<employee@example.test>");
  assert.match(email.subject, /^Weekendschool Test: Kademe hesabını etkinleştirme \/ Kademe-account activeren$/);
  assert.ok(email.text.indexOf("Bağlantıyı açın") < email.text.indexOf("Open de link"), "Turkish comes first");
  assert.ok(email.html.indexOf("Bağlantıyı açın") < email.html.indexOf("Open de link"), "Turkish comes first");
  assert.doesNotMatch(email.subject, /Leerling Eén/, "the subject is readable on a locked phone");
  for (const body of [email.text, email.html]) {
    assert.match(body, /Weekendschool Test heeft op Kademe een account gemaakt voor Leerling Eén/);
    assert.match(body, /Weekendschool Test, Leerling Eén için Kademe/);
    assert.match(body, /72 uur geldig/);
    assert.match(body, /72 saat geçerlidir/);
    assert.ok(body.includes(url));
    assert.doesNotMatch(body, /employee@example\.test/);
    assert.doesNotMatch(body, /Set your password|organization/);
  }
});

test("an invitation in one language holds only that language", () => {
  const url = "https://lms.example.test/auth/activate#token=x";
  const nl = createEmployeeInvitationEmail("a@example.test", url, details, ["nl"]);
  const tr = createEmployeeInvitationEmail("a@example.test", url, details, ["tr"]);
  assert.equal(nl.subject, "Weekendschool Test: Kademe-account activeren");
  assert.equal(tr.subject, "Weekendschool Test: Kademe hesabını etkinleştirme");
  assert.match(nl.html, /<html lang="nl">/);
  assert.match(tr.html, /<html lang="tr">/);
  for (const body of [nl.text, nl.html]) assert.doesNotMatch(body, /Bağlantı|Düğme/);
  for (const body of [tr.text, tr.html]) assert.doesNotMatch(body, /wachtwoord|knop/);
});

test("names from the school cannot add markup or lines to the invitation", () => {
  const url = "https://lms.example.test/auth/activate#token=x";
  const email = createEmployeeInvitationEmail("a@example.test", url, { schoolName: "School\r\nBcc: x", learnerName: "<img src=x>\nKlik hier" }, ["nl"]);
  assert.doesNotMatch(email.subject, /[\r\n]/);
  assert.doesNotMatch(email.html, /<img/);
  assert.match(email.html, /&lt;img src=x&gt; Klik hier/);
  assert.match(createEmployeeInvitationEmail("a@example.test", url, { schoolName: "School", learnerName: null }, ["nl"]).text, /een account voor je gemaakt/);
});

test("Brevo adapter sends both email alternatives with server-only credentials", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const provider = createBrevoEmailProvider(configuration, {
    fetchImplementation: async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return Response.json({ messageId: "mock-message-id" }, { status: 201 });
    },
  });
  const message = createEmployeeInvitationEmail("employee@example.test", "https://lms.example.test/#token=secret-token", details, ["tr", "nl"]);
  await provider.send(message);

  assert.equal(requestUrl, "https://api.brevo.com/v3/smtp/email");
  assert.equal(requestInit?.method, "POST");
  const headers = new Headers(requestInit?.headers);
  assert.equal(headers.get("api-key"), configuration.apiKey);
  assert.equal(headers.get("cache-control"), null);
  assert.equal(requestInit?.cache, "no-store");
  assert.equal(requestInit?.redirect, "error");
  const payload = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
  assert.deepEqual(payload.sender, { email: configuration.senderEmail, name: configuration.senderName });
  assert.deepEqual(payload.to, [{ email: "employee@example.test", contactPixelTrackingConsent: false }]);
  assert.equal(payload.subject, message.subject);
  assert.equal(payload.htmlContent, message.html);
  assert.equal(payload.textContent, message.text);
});

test("Brevo rejection is sanitized and never includes provider body or request data", async () => {
  const secret = "xkeysib-secret-value";
  const token = "private-activation-token";
  const provider = createBrevoEmailProvider({ ...configuration, apiKey: secret }, {
    fetchImplementation: async () => Response.json({ message: `${secret} ${token}` }, { status: 401 }),
  });
  await assert.rejects(
    provider.send(createEmployeeInvitationEmail("employee@example.test", `https://example.test/#${token}`, details, ["tr", "nl"])),
    (error: unknown) => {
      assert.ok(error instanceof EmailDeliveryError);
      assert.equal(error.code, "provider_rejected");
      assert.doesNotMatch(error.message, new RegExp(`${secret}|${token}`));
      return true;
    },
  );
});

test("missing Brevo configuration fails before making a network request", async () => {
  let requestCount = 0;
  const provider = createBrevoEmailProvider({ senderName: "Kademe" }, {
    fetchImplementation: async () => {
      requestCount += 1;
      return Response.json({ messageId: "unexpected" }, { status: 201 });
    },
  });
  await assert.rejects(
    provider.send(createEmployeeInvitationEmail("employee@example.test", "https://example.test/#token", details, ["tr", "nl"])),
    (error: unknown) => error instanceof EmailDeliveryError && error.code === "configuration",
  );
  assert.equal(requestCount, 0);
});

test("Brevo request timeout is translated without exposing the underlying error", async () => {
  const provider = createBrevoEmailProvider(configuration, {
    timeoutMs: 5,
    fetchImplementation: async (_input, init) => await new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("token and API key")), { once: true });
    }),
  });
  await assert.rejects(
    provider.send(createEmployeeInvitationEmail("employee@example.test", "https://example.test/#token", details, ["tr", "nl"])),
    (error: unknown) => {
      assert.ok(error instanceof EmailDeliveryError);
      assert.equal(error.code, "timeout");
      assert.doesNotMatch(error.message, /token|API key/);
      return true;
    },
  );
});
