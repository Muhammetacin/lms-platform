import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError, ORGANIZATION_PERMISSION_ROLES, type OrganizationPermission } from "../src/lib/authorization-core.ts";
import { createClassbookHandlers, type ClassbookStore } from "../src/lib/classbook-handlers.ts";
import type { OrganizationRole } from "../src/generated/prisma/enums.ts";
import type { TenantContext } from "../src/lib/tenant-context-core.ts";

const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const team = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const session = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const learner = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const rank: Record<OrganizationRole, number> = { MEMBER: 1, COACH: 2, ADMIN: 3, OWNER: 4 };
const view = { id: session, teamId: team, date: "2026-12-19", startTime: null, topic: "Les", summary: null, homework: null, homeworkModule: null, attendanceTakenAt: null, attendance: [] };

function setup(role: OrganizationRole, options: { enabled?: boolean; recorded?: boolean } = {}) {
  const calls: Array<[string, ...unknown[]]> = [];
  const store: ClassbookStore = {
    isEnabled: async () => options.enabled ?? true,
    listTeams: async () => [{ id: team, name: "Klas 3A" }],
    teamWeek: async (_o, teamId, start, end) => (calls.push(["teamWeek", teamId, start, end]), { team: { id: team, name: "Klas 3A" }, week: { start, end }, learners: [], sessions: [], modules: [] }),
    createSession: async (_o, _u, teamId, input) => (calls.push(["create", teamId, input]), { kind: "saved", session: view }),
    updateSession: async (_o, _u, id, input, today) => (calls.push(["update", id, input, today]), { kind: "saved", session: view }),
    findSession: async () => ({ recorded: options.recorded ?? false }),
    deleteSession: async (_o, _u, id, { allowRecorded }) => (calls.push(["delete", id]), options.recorded && !allowRecorded ? "recorded" : "deleted"),
    recordAttendance: async (_o, _u, id, entries, today) => (calls.push(["attendance", id, entries, today]), { kind: "saved", session: view }),
    learnerWeek: async (_o, _u, start, end, today) => (calls.push(["learner", start, end, today]), {
      week: { start, end }, today, teams: [], sessions: [], schoolYear: { from: "2026-09-01", counts: { PRESENT: 0, LATE: 0, EXCUSED: 0, ABSENT: 0 } },
    }),
  };
  const tenant: TenantContext = { userId: crypto.randomUUID(), organizationId: org, role };
  const handlers = createClassbookHandlers({
    requireTenantContext: async () => tenant,
    requirePermission: async (_organizationId: string, permission: OrganizationPermission) => {
      if (rank[role] < rank[ORGANIZATION_PERMISSION_ROLES[permission]]) throw new AuthorizationError("forbidden");
    },
    getStore: async () => store,
    isTrustedRequest: (request) => request.headers.get("origin") === "https://kademe.test",
    readBody: async (request) => request.json(),
    now: () => new Date("2026-12-19T09:00:00Z"),
  });
  return { handlers, calls };
}

const get = (path: string) => new Request(`https://kademe.test${path}`);
const send = (method: string, body: unknown, origin = "https://kademe.test") =>
  new Request("https://kademe.test/api", { method, headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });

test("all classbook routes answer 404 while the module is off", async () => {
  const { handlers } = setup("OWNER", { enabled: false });
  for (const response of [
    await handlers.teams(get("/")),
    await handlers.teamWeek(get("/"), team),
    await handlers.createSession(send("POST", { date: "2026-12-19", topic: "Les" }), team),
    await handlers.recordAttendance(send("PUT", { entries: [{ membershipId: learner, status: "PRESENT" }] }), session),
  ]) {
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "classbook_disabled" });
  }
  assert.equal((await setup("MEMBER", { enabled: false }).handlers.learnerWeek(get("/"))).status, 404);
});

test("teachers keep the classbook; learners cannot", async () => {
  const learnerSide = setup("MEMBER").handlers;
  assert.equal((await learnerSide.teams(get("/"))).status, 403);
  assert.equal((await learnerSide.createSession(send("POST", { date: "2026-12-19", topic: "Les" }), team)).status, 403);
  const { handlers, calls } = setup("COACH");
  assert.equal((await handlers.teams(get("/"))).status, 200);
  const created = await handlers.createSession(send("POST", { date: "2026-12-26", topic: " Sura Al-Fatiha ", homework: "Vers 1-3" }), team);
  assert.equal(created.status, 201);
  assert.deepEqual(calls.at(-1), ["create", team, { date: "2026-12-26", startTime: null, topic: "Sura Al-Fatiha", summary: null, homework: "Vers 1-3", homeworkModuleId: null }]);
});

test("changes need a trusted request and valid input", async () => {
  const { handlers, calls } = setup("COACH");
  assert.equal((await handlers.createSession(send("POST", { date: "2026-12-19", topic: "Les" }, "https://evil.test"), team)).status, 403);
  const bad = await handlers.createSession(send("POST", { date: "2026-13-01", topic: "Les" }), team);
  assert.equal(bad.status, 400);
  assert.deepEqual(await bad.json(), { error: "invalid_request", field: "date" });
  assert.equal((await handlers.recordAttendance(send("PUT", { entries: [{ membershipId: learner, status: "MAYBE" }] }), session)).status, 400);
  assert.equal((await handlers.updateSession(send("PUT", { date: "2026-12-19", topic: "Les" }), "not-a-uuid")).status, 404);
  assert.equal(calls.length, 0);
});

test("the week defaults to the current Brussels week and can be chosen", async () => {
  const { handlers, calls } = setup("COACH");
  await handlers.teamWeek(get("/"), team);
  assert.deepEqual(calls.at(-1), ["teamWeek", team, "2026-12-14", "2026-12-20"]);
  await handlers.teamWeek(get("/?week=2026-12-23"), team);
  assert.deepEqual(calls.at(-1), ["teamWeek", team, "2026-12-21", "2026-12-27"]);
  assert.equal((await handlers.teamWeek(get("/?week=morgen"), team)).status, 400);
});

test("only a school administrator deletes a lesson that already has attendance", async () => {
  assert.equal((await setup("COACH").handlers.deleteSession(send("DELETE", {}), session)).status, 204);
  const recorded = await setup("COACH", { recorded: true }).handlers.deleteSession(send("DELETE", {}), session);
  assert.equal(recorded.status, 403);
  assert.deepEqual(await recorded.json(), { error: "recorded_session" });
  assert.equal((await setup("ADMIN", { recorded: true }).handlers.deleteSession(send("DELETE", {}), session)).status, 204);
});

test("attendance and the learner week pass today's Brussels date to the store", async () => {
  const { handlers, calls } = setup("COACH");
  const saved = await handlers.recordAttendance(send("PUT", { entries: [{ membershipId: learner, status: "LATE", note: "10 min" }] }), session);
  assert.equal(saved.status, 200);
  assert.deepEqual(calls.at(-1), ["attendance", session, [{ membershipId: learner, status: "LATE", note: "10 min" }], "2026-12-19"]);
  const learnerSide = setup("MEMBER");
  assert.equal((await learnerSide.handlers.learnerWeek(get("/?week=2026-12-07"))).status, 200);
  assert.deepEqual(learnerSide.calls.at(-1), ["learner", "2026-12-07", "2026-12-13", "2026-12-19"]);
  assert.equal((await setup("COACH").handlers.learnerWeek(get("/"))).status, 403, "staff have no learner week");
});
