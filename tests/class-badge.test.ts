import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError } from "../src/lib/authorization-core.ts";
import {
  addMonths,
  classBadgeTitle,
  classBadgeValidity,
  createClassBadgeHandlers,
  parseClassBadgeAwardInput,
  parseClassBadgeInput,
  type ClassBadge,
  type ClassBadgeStore,
} from "../src/lib/class-badge-core.ts";
import { computeLearnerStats, type LearnerEvents } from "../src/lib/learner-trophy-core.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const organizationId = "dc14fd7e-dd80-4c69-8b61-b1816c6627c6";
const userId = "5aa6d920-65d1-4d2e-97c0-7b236f40d8ef";
const badgeId = "2efc943b-32ac-4af9-8db7-8d5bfa9cc6aa";
const learnerId = "7b0f7a9e-1d1f-4c55-9a51-0b5f0e3b7c11";

const badge: ClassBadge = {
  id: badgeId, titleNl: "Surah Al-Fatiha", titleTr: "Fatiha suresi", descriptionNl: null, descriptionTr: null,
  icon: "BOOK", grade: "SILVER", validityMonths: 12, activeAwards: 0,
};

class Store implements ClassBadgeStore {
  calls: unknown[][] = [];
  async list() { return [badge]; }
  async detail() { return null; }
  async create(...args: unknown[]) { this.calls.push(["create", ...args]); return { kind: "saved" as const, badge }; }
  async update(...args: unknown[]) { this.calls.push(["update", ...args]); return { kind: "saved" as const, badge }; }
  async delete(...args: unknown[]) { this.calls.push(["delete", ...args]); return "has_awards" as const; }
  async award(...args: unknown[]) { this.calls.push(["award", ...args]); return { kind: "awarded" as const, awarded: 1, alreadyHeld: 0 }; }
  async revoke(...args: unknown[]) { this.calls.push(["revoke", ...args]); return "revoked" as const; }
  async renew(...args: unknown[]) { this.calls.push(["renew", ...args]); return "renewed" as const; }
  async decline(...args: unknown[]) { this.calls.push(["decline", ...args]); return "no_expiry" as const; }
  async reviewQueue() { return []; }
}

function handlers(store: Store, role: TenantContext["role"], trusted = true) {
  return createClassBadgeHandlers({
    requireTenantContext: async () => ({ userId, organizationId, role }),
    requirePermission: async () => {
      if (role === "MEMBER") throw new AuthorizationError("forbidden");
    },
    getStore: async () => store,
    isTrustedRequest: () => trusted,
    readBody: (request) => request.json(),
  });
}

const post = (body: unknown) => new Request("https://lms.test", { method: "POST", body: JSON.stringify(body) });
const valid = { titleNl: "  Surah   Al-Fatiha ", titleTr: "", descriptionNl: " Uit het hoofd. ", icon: "MOON", grade: "GOLD" };

test("class badge input is trimmed and validated", () => {
  assert.deepEqual(parseClassBadgeInput(valid), {
    titleNl: "Surah Al-Fatiha", titleTr: null, descriptionNl: "Uit het hoofd.", descriptionTr: null, icon: "MOON", grade: "GOLD", validityMonths: null,
  });
  assert.equal(parseClassBadgeInput({ ...valid, validityMonths: 12 })?.validityMonths, 12);
  assert.equal(parseClassBadgeInput({ ...valid, validityMonths: 0 }), null);
  assert.equal(parseClassBadgeInput({ ...valid, validityMonths: 61 }), null);
  assert.equal(parseClassBadgeInput({ ...valid, validityMonths: 1.5 }), null);
  assert.equal(parseClassBadgeInput({ ...valid, validityMonths: "12" }), null);
  assert.equal(parseClassBadgeInput({ ...valid, titleNl: " " }), null);
  assert.equal(parseClassBadgeInput({ ...valid, titleNl: "x".repeat(61) }), null);
  assert.equal(parseClassBadgeInput({ ...valid, icon: "ROCKET" }), null);
  assert.equal(parseClassBadgeInput({ ...valid, grade: "PLATINUM" }), null);
  assert.equal(parseClassBadgeInput({ ...valid, extra: true }), null);
  assert.equal(parseClassBadgeInput({ ...valid, descriptionTr: "x".repeat(301) }), null);
});

test("award input needs learner ids and a short note", () => {
  assert.deepEqual(parseClassBadgeAwardInput({ membershipIds: [learnerId, learnerId], note: " Al-Mulk " }), { membershipIds: [learnerId], note: "Al-Mulk" });
  assert.deepEqual(parseClassBadgeAwardInput({ membershipIds: [learnerId] }), { membershipIds: [learnerId], note: null });
  assert.equal(parseClassBadgeAwardInput({ membershipIds: [] }), null);
  assert.equal(parseClassBadgeAwardInput({ membershipIds: ["not-a-uuid"] }), null);
  assert.equal(parseClassBadgeAwardInput({ membershipIds: [learnerId], note: "x".repeat(201) }), null);
});

test("Turkish title falls back to Dutch", () => {
  assert.equal(classBadgeTitle(badge, "tr"), "Fatiha suresi");
  assert.equal(classBadgeTitle({ ...badge, titleTr: null }, "tr"), "Surah Al-Fatiha");
  assert.equal(classBadgeTitle(badge, "nl"), "Surah Al-Fatiha");
});

test("learners cannot manage class badges; teachers can", async () => {
  const learnerStore = new Store();
  assert.equal((await handlers(learnerStore, "MEMBER").create(post(valid))).status, 403);
  assert.equal((await handlers(learnerStore, "MEMBER").award(post({ membershipIds: [learnerId] }), badgeId)).status, 403);
  assert.deepEqual(learnerStore.calls, []);

  const store = new Store();
  assert.equal((await handlers(store, "COACH").create(post(valid))).status, 201);
  const awarded = await handlers(store, "COACH").award(post({ membershipIds: [learnerId], note: "Al-Mulk" }), badgeId);
  assert.equal(awarded.status, 200);
  assert.deepEqual(await awarded.json(), { awarded: 1, alreadyHeld: 0 });
  assert.equal((await handlers(store, "COACH").revoke(post({}), badgeId, learnerId)).status, 204);
  assert.equal((await handlers(store, "COACH").delete(post({}), badgeId)).status, 409);
  assert.deepEqual(store.calls.map(([name]) => name), ["create", "award", "revoke", "delete"]);
  assert.deepEqual(store.calls[1], ["award", organizationId, userId, badgeId, [learnerId], "Al-Mulk"]);
});

test("class badge requests are validated", async () => {
  const store = new Store();
  assert.equal((await handlers(store, "COACH", false).create(post(valid))).status, 403);
  assert.equal((await handlers(store, "COACH").create(post({ ...valid, icon: "X" }))).status, 400);
  assert.equal((await handlers(store, "COACH").update(post(valid), "nope")).status, 404);
  assert.equal((await handlers(store, "COACH").award(post({ membershipIds: "x" }), badgeId)).status, 400);
  assert.deepEqual(store.calls, []);
});

test("class badges add XP by grade", () => {
  const events: LearnerEvents = { lessons: [], quizAttempts: [], taskSubmissions: [], awards: [], hasPhoto: false };
  const now = new Date("2026-12-09T12:00:00Z");
  const without = computeLearnerStats(events, new Map(), now);
  const withBadges = computeLearnerStats({
    ...events,
    classBadges: [{ grade: "BRONZE", at: new Date("2026-01-10T10:00:00Z") }, { grade: "GOLD", at: new Date("2026-12-08T10:00:00Z") }],
  }, new Map(), now);
  assert.equal(withBadges.baseXp - without.baseXp, 115);
  assert.equal(withBadges.weekXp - without.weekXp, 100);
});

test("validity runs in calendar months and opens a review window 30 days before the end", () => {
  assert.equal(addMonths(new Date("2026-12-08T10:00:00Z"), 12).toISOString(), "2027-12-08T10:00:00.000Z");
  assert.equal(addMonths(new Date("2027-01-31T10:00:00Z"), 1).toISOString(), "2027-02-28T10:00:00.000Z");
  assert.equal(addMonths(new Date("2028-02-29T10:00:00Z"), 12).toISOString(), "2029-02-28T10:00:00.000Z");
  const now = new Date("2026-12-08T12:00:00Z");
  assert.equal(classBadgeValidity(null, now), "permanent");
  assert.equal(classBadgeValidity(new Date("2027-02-01T00:00:00Z"), now), "valid");
  assert.equal(classBadgeValidity(new Date("2027-01-06T00:00:00Z"), now), "review");
  assert.equal(classBadgeValidity(now, now), "expired");
});

test("renewing and declining go through the store", async () => {
  const store = new Store();
  assert.equal((await handlers(store, "MEMBER").renew(post({}), badgeId, learnerId)).status, 403);
  assert.equal((await handlers(store, "COACH").renew(post({}), badgeId, learnerId)).status, 204);
  assert.equal((await handlers(store, "COACH").decline(post({}), badgeId, learnerId)).status, 409);
  assert.equal((await handlers(store, "COACH").renew(post({}), badgeId, "x")).status, 404);
  assert.deepEqual(store.calls.map(([name]) => name), ["renew", "decline"]);
});
