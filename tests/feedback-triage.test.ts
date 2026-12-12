import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError } from "../src/lib/authorization-core.ts";
import {
  createFeedbackTriageHandlers,
  feedbackNumberQuery,
  parseFeedbackBulk,
  parseFeedbackChange,
  parseFeedbackEpicInput,
  parseFeedbackQueueFilters,
  parseFeedbackTriageComment,
  type FeedbackTriageStore,
} from "../src/lib/feedback-triage-core.ts";

const id = (n: number) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;

test("queue filters are read from the address bar and fall back safely", () => {
  assert.deepEqual(parseFeedbackQueueFilters(new URLSearchParams("status=open&category=BUG&priority=none&epic=none&q=%20KD-0042%20&sort=priority&page=3")), {
    status: "open", category: "BUG", priority: "none", organizationId: null, epicId: "none", q: "KD-0042", sort: "priority", page: 3,
  });
  assert.deepEqual(parseFeedbackQueueFilters(new URLSearchParams(`status=IN_REVIEW&school=${id(1)}&epic=${id(2)}&priority=URGENT`)), {
    status: "IN_REVIEW", category: null, priority: "URGENT", organizationId: id(1), epicId: id(2), q: null, sort: "newest", page: 1,
  });
  assert.deepEqual(parseFeedbackQueueFilters(new URLSearchParams("status=x&category=y&priority=z&school=1&epic=2&sort=random&page=-1")), {
    status: null, category: null, priority: null, organizationId: null, epicId: null, q: null, sort: "newest", page: 1,
  });
  assert.equal(feedbackNumberQuery("KD-0042"), 42);
  assert.equal(feedbackNumberQuery("kd42"), 42);
  assert.equal(feedbackNumberQuery("42"), 42);
  assert.equal(feedbackNumberQuery("knop"), null);
});

test("a change names valid values; a duplicate always names its original", () => {
  assert.deepEqual(parseFeedbackChange({ status: "PLANNED", priority: null, epicId: null }), { status: "PLANNED", priority: null, epicId: null });
  assert.deepEqual(parseFeedbackChange({ status: "DUPLICATE", duplicateOfId: id(3) }), { status: "DUPLICATE", duplicateOfId: id(3) });
  for (const broken of [{}, { status: "DUPLICATE" }, { duplicateOfId: id(3) }, { status: "DONE" }, { priority: "HUGE" }, { category: "OTHER" }, { epicId: "x" }, { other: 1 }, null]) {
    assert.equal(parseFeedbackChange(broken), null, JSON.stringify(broken));
  }
});

test("bulk takes up to 100 tickets and no duplicates", () => {
  assert.deepEqual(parseFeedbackBulk({ ticketIds: [id(1), id(1), id(2)], epicId: id(9) }), { ticketIds: [id(1), id(2)], change: { epicId: id(9) } });
  assert.equal(parseFeedbackBulk({ ticketIds: [], epicId: id(9) }), null);
  assert.equal(parseFeedbackBulk({ ticketIds: Array.from({ length: 101 }, (_, n) => id(n)), status: "PLANNED" }), null);
  assert.equal(parseFeedbackBulk({ ticketIds: [id(1)], status: "DUPLICATE", duplicateOfId: id(2) }), null);
  assert.equal(parseFeedbackBulk({ ticketIds: [id(1)], category: "BUG" }), null);
  assert.equal(parseFeedbackBulk({ ticketIds: [id(1)] }), null);
});

test("comments, internal notes and epics", () => {
  assert.deepEqual(parseFeedbackTriageComment({ body: "Opgelost in v1.2", internal: false }), { body: "Opgelost in v1.2", internal: false });
  assert.deepEqual(parseFeedbackTriageComment({ body: "Alleen voor mij", internal: true }), { body: "Alleen voor mij", internal: true });
  assert.deepEqual(parseFeedbackTriageComment({ body: "Zonder vlag" }), { body: "Zonder vlag", internal: false });
  assert.equal(parseFeedbackTriageComment({ body: "x", internal: "ja" }), null);
  assert.deepEqual(parseFeedbackEpicInput({ title: "  Opslaan  verbeteren " }), { title: "Opslaan verbeteren", description: null, status: "OPEN" });
  assert.equal(parseFeedbackEpicInput({ title: "" }), null);
  assert.equal(parseFeedbackEpicInput({ title: "x", status: "CLOSED" }), null);
});

test("only the platformbeheerder reaches the triage store", async () => {
  let storeCalls = 0;
  const store = new Proxy({} as FeedbackTriageStore, {
    get: (_target, method: string) => (method === "then" ? undefined : async () => {
      storeCalls += 1;
      if (method === "change") return { kind: "invalid_duplicate" };
      if (method === "bulk") return { kind: "not_found", missing: [id(2)] };
      return { tickets: [] };
    }),
  });
  const make = (admin: boolean, trusted = true) => createFeedbackTriageHandlers({
    requirePlatformAdmin: async () => { if (!admin) throw new AuthorizationError("forbidden"); return "admin"; },
    getStore: async () => store,
    isTrustedRequest: () => trusted,
    readBody: async (request) => request.json(),
    accessErrorStatus: (error) => (error instanceof AuthorizationError ? { status: error.status, code: error.code } : null),
  });
  const patch = (body: unknown) => new Request("https://kademe.test/x", { method: "PATCH", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

  assert.equal((await make(false).queue(new Request("https://kademe.test/api/platform/feedback"))).status, 403);
  assert.equal((await make(false).change(patch({ status: "PLANNED" }), id(1))).status, 403);
  assert.equal(storeCalls, 0);
  assert.equal((await make(true, false).change(patch({ status: "PLANNED" }), id(1))).status, 403, "origin check on changes");
  assert.equal((await make(true).queue(new Request("https://kademe.test/api/platform/feedback"))).status, 200);
  assert.equal((await make(true).change(patch({ status: "DUPLICATE", duplicateOfId: id(1) }), id(1))).status, 422);
  assert.equal((await make(true).change(patch({ status: "NOPE" }), id(1))).status, 400);
  const bulk = await make(true).bulk(new Request("https://kademe.test/x", { method: "POST", body: JSON.stringify({ ticketIds: [id(1), id(2)], epicId: id(9) }), headers: { "content-type": "application/json" } }));
  assert.equal(bulk.status, 404);
  assert.deepEqual((await bulk.json()).missing, [id(2)]);
});
