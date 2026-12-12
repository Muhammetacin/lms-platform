import assert from "node:assert/strict";
import test from "node:test";
import { AuthorizationError, ORGANIZATION_PERMISSION_ROLES } from "../src/lib/authorization-core.ts";
import {
  canDeleteLearnerHistory,
  courseTitleConfirmed,
  emptyLearnerHistoryImpact,
  hasLearnerHistory,
  learnerHistoryFromBody,
  learnerHistoryLines,
  parseDeleteConfirmation,
} from "../src/lib/learner-history-core.ts";
import { deleteLessonRequest, deleteModuleRequest } from "../src/lib/course-builder-ui-core.ts";
import { deleteCourseRequest } from "../src/lib/course-management-core.ts";

const nl = (dutch: string) => dutch;
const tr = (_dutch: string, turkish: string) => turkish;

test("alleen directeur en schoolbeheerder mogen leerlinghistoriek verwijderen", () => {
  assert.equal(ORGANIZATION_PERMISSION_ROLES.DELETE_LEARNER_HISTORY, "ADMIN");
});

test("verwijderbevestiging: leeg is niets bevestigd, onbekende velden zijn ongeldig", () => {
  assert.deepEqual(parseDeleteConfirmation(null), { confirmLearnerHistory: false, confirmTitle: null });
  assert.deepEqual(parseDeleteConfirmation({}), { confirmLearnerHistory: false, confirmTitle: null });
  assert.deepEqual(parseDeleteConfirmation({ confirmLearnerHistory: true }), { confirmLearnerHistory: true, confirmTitle: null });
  assert.deepEqual(parseDeleteConfirmation({ confirmTitle: "Wiskunde" }), { confirmLearnerHistory: false, confirmTitle: "Wiskunde" });
  for (const invalid of [[], "ja", { confirm: true }, { confirmLearnerHistory: "true" }, { confirmTitle: 3 }, { confirmTitle: "x".repeat(401) }]) {
    assert.equal(parseDeleteConfirmation(invalid), null);
  }
});

test("cursustitel moet exact overgetypt worden", () => {
  assert.equal(courseTitleConfirmed("Wiskunde 1", " Wiskunde 1 "), true);
  assert.equal(courseTitleConfirmed("Wiskunde 1", "wiskunde 1"), false);
  assert.equal(courseTitleConfirmed("Wiskunde 1", ""), false);
  assert.equal(courseTitleConfirmed("Wiskunde 1", null), false);
});

test("historiek telt alleen werk van leerlingen", () => {
  assert.equal(hasLearnerHistory(emptyLearnerHistoryImpact), false);
  assert.equal(hasLearnerHistory({ ...emptyLearnerHistoryImpact, quizAttempts: 1 }), true);
  assert.equal(hasLearnerHistory({ ...emptyLearnerHistoryImpact, awards: 1 }), true);
});

test("waarschuwing toont alleen wat er echt is, in NL en TR", () => {
  const impact = { ...emptyLearnerHistoryImpact, learners: 3, lessonCompletions: 1, quizAttempts: 4 };
  assert.deepEqual(learnerHistoryLines(impact, nl), ["3 leerlingen", "1 afgeronde les", "4 quizpogingen"]);
  assert.deepEqual(learnerHistoryLines(impact, tr), ["3 öğrenci", "1 tamamlanan ders", "4 test denemesi"]);
});

test("antwoorden van de API worden herkend", () => {
  const impact = { ...emptyLearnerHistoryImpact, learners: 1, lessonCompletions: 1 };
  assert.deepEqual(learnerHistoryFromBody({ error: "learner_history_delete_forbidden", impact }), {
    code: "learner_history_delete_forbidden", impact,
  });
  assert.equal(learnerHistoryFromBody({ error: "forbidden" }), null);
  assert.equal(learnerHistoryFromBody({ error: "course_title_mismatch", impact: { learners: -1 } }), null);
});

test("rechtencontrole: alleen forbidden betekent nee", async () => {
  assert.equal(await canDeleteLearnerHistory(async () => {}, "org"), true);
  assert.equal(await canDeleteLearnerHistory(async () => { throw new AuthorizationError("forbidden"); }, "org"), false);
  await assert.rejects(canDeleteLearnerHistory(async () => { throw new AuthorizationError("unauthenticated"); }, "org"));
});

test("verzoeken sturen de bevestiging pas na de waarschuwing mee", () => {
  assert.deepEqual(JSON.parse(deleteLessonRequest().body), {});
  assert.deepEqual(JSON.parse(deleteLessonRequest(true).body), { confirmLearnerHistory: true });
  assert.deepEqual(JSON.parse(deleteModuleRequest(true).body), { confirmLearnerHistory: true });
  assert.deepEqual(JSON.parse(deleteCourseRequest().body), {});
  assert.deepEqual(JSON.parse(deleteCourseRequest("Wiskunde 1").body), { confirmTitle: "Wiskunde 1" });
});
