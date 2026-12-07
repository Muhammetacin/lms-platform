import assert from "node:assert/strict";
import test from "node:test";
import {
  brusselsWeek, computeLearnerStats, courseAwardTier, platinumTrophy, trophyCatalog, trophyXp, weekStreak, type LearnerEvents,
} from "../src/lib/learner-trophy-core.ts";
import { xpRewards } from "../src/lib/learner-xp-core.ts";

const at = (iso: string) => new Date(iso);
const empty = (): LearnerEvents => ({ lessons: [], quizAttempts: [], taskSubmissions: [], awards: [], hasPhoto: false });
const earned = (events: LearnerEvents, quizzes = new Map<string, string[]>(), now = at("2026-12-09T12:00:00Z")) =>
  new Map(computeLearnerStats(events, quizzes, now).trophies.map((trophy) => [trophy.id, trophy]));

test("the trophy catalog has unique ids, three grades and Dutch and Turkish texts", () => {
  const ids = [...trophyCatalog.map(({ id }) => id), platinumTrophy.id];
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(trophyCatalog.map(({ grade }) => grade)), new Set(["BRONZE", "SILVER", "GOLD"]));
  for (const trophy of [...trophyCatalog, platinumTrophy]) {
    for (const text of [...trophy.title, ...trophy.description]) assert.ok(text.trim().length > 0, trophy.id);
  }
});

test("weeks follow Brussels time, start on Monday and include weekends", () => {
  // Sunday 23:30 in Brussels is still the previous week; Monday 00:30 Brussels is the new one.
  assert.equal(brusselsWeek(at("2026-12-06T22:30:00Z")) + 7, brusselsWeek(at("2026-12-06T23:30:00Z")));
  assert.equal(brusselsWeek(at("2026-12-12T10:00:00Z")), brusselsWeek(at("2026-12-07T10:00:00Z")));
  // Saturday-only learning across the new year still forms a streak.
  const saturdays = ["2026-12-19", "2026-12-26", "2027-01-02"].map((day) => at(`${day}T09:00:00Z`));
  assert.deepEqual(weekStreak(saturdays, 3), { at: saturdays[2] });
  assert.equal(weekStreak([saturdays[0]!, saturdays[2]!], 2), null);
  assert.equal(weekStreak([], 1), null);
});

test("course award tiers follow the average best quiz score", () => {
  assert.equal(courseAwardTier(100), "GOLD");
  assert.equal(courseAwardTier(90), "GOLD");
  assert.equal(courseAwardTier(89.99), "SILVER");
  assert.equal(courseAwardTier(75), "SILVER");
  assert.equal(courseAwardTier(74.99), "BRONZE");
  assert.equal(courseAwardTier(0), "BRONZE");

  const events = empty();
  const attempt = (quizId: string, score: number, iso: string) => ({ quizId, courseId: "c1", score, totalQuestions: 10, passed: score >= 5, at: at(iso) });
  events.quizAttempts.push(attempt("q1", 8, "2026-12-01T10:00:00Z"), attempt("q2", 10, "2026-12-01T11:00:00Z"));
  events.awards.push(
    { id: "a1", courseId: "c1", kind: "BADGE", at: at("2026-12-01T12:00:00Z") },
    { id: "a2", courseId: "no-quiz", kind: "CERTIFICATE", at: at("2026-12-01T12:00:00Z") },
  );
  const quizzes = new Map([["c1", ["q1", "q2"]]]);
  assert.deepEqual([...computeLearnerStats(events, quizzes).awardTiers], [["a1", "GOLD"]]);
  events.quizAttempts[0]!.score = 6;
  assert.equal(computeLearnerStats(events, quizzes).awardTiers.get("a1"), "SILVER");
});

test("quiz trophies reward a first-try perfect score and a pass after a failed attempt", () => {
  const events = empty();
  const attempt = (quizId: string, score: number, passed: boolean, iso: string) => ({ quizId, courseId: "c1", score, totalQuestions: 4, passed, at: at(iso) });
  events.quizAttempts.push(
    attempt("q1", 1, false, "2026-12-01T10:00:00Z"),
    attempt("q1", 4, true, "2026-12-02T10:00:00Z"),
    attempt("q2", 4, true, "2026-12-03T10:00:00Z"),
  );
  const trophies = earned(events);
  assert.deepEqual(trophies.get("quizstarter")?.earnedAt, at("2026-12-01T10:00:00Z"));
  assert.deepEqual(trophies.get("herkansing")?.earnedAt, at("2026-12-02T10:00:00Z"));
  // q1 was perfect only on the second try, so only q2 counts.
  assert.deepEqual(trophies.get("foutloos")?.earnedAt, at("2026-12-03T10:00:00Z"));
  assert.equal(trophies.get("perfectionist")?.earned, false);
});

test("XP adds trophy XP, counts this week's trophies and keeps level 50 independent of trophies", () => {
  const events = empty();
  events.lessons.push(at("2026-12-01T10:00:00Z"), at("2026-12-08T10:00:00Z"));
  events.hasPhoto = true;
  const stats = computeLearnerStats(events, new Map(), at("2026-12-09T12:00:00Z"));
  // Two lessons (20) + Eerste stap (15) + Dat ben ik (15, no date).
  assert.equal(stats.baseXp, 2 * xpRewards.lesson);
  assert.equal(stats.xp, 20 + 2 * trophyXp.BRONZE);
  // This week: one lesson only; Eerste stap was earned last week and the photo trophy has no date.
  assert.equal(stats.weekXp, 10);
  assert.equal(new Map(stats.trophies.map((trophy) => [trophy.id, trophy])).get("dat-ben-ik")?.earnedAt, null);

  const busy = empty();
  for (let index = 0; index < 113; index += 1) busy.lessons.push(new Date(Date.UTC(2026, 0, 1) + index * 3_600_000));
  assert.equal(earned(busy).get("halverwege-de-top")?.earned, false);
  busy.lessons.push(at("2026-03-01T10:00:00Z"));
  assert.deepEqual(earned(busy).get("halverwege-de-top")?.earnedAt, at("2026-03-01T10:00:00Z"));
});

test("platinum requires every other trophy and is dated by the last one", () => {
  const events = empty();
  const weekly = (week: number) => new Date(Date.UTC(2026, 0, 5) + week * 7 * 86_400_000);
  for (let index = 0; index < 200; index += 1) events.lessons.push(weekly(index % 20));
  for (let quiz = 0; quiz < 10; quiz += 1) {
    events.quizAttempts.push({ quizId: `q${quiz}`, courseId: `c${quiz}`, score: 2, totalQuestions: 2, passed: true, at: weekly(quiz) });
  }
  events.quizAttempts.push(
    { quizId: "retry", courseId: "c0", score: 0, totalQuestions: 2, passed: false, at: weekly(1) },
    { quizId: "retry", courseId: "c0", score: 2, totalQuestions: 2, passed: true, at: weekly(2) },
  );
  events.taskSubmissions.push({ lessonId: "t1", approved: true, submittedAt: weekly(3), reviewedAt: weekly(3) });
  const quizzes = new Map<string, string[]>();
  for (let course = 0; course < 5; course += 1) {
    quizzes.set(`c${course}`, [`q${course}`]);
    events.awards.push({ id: `a${course}`, courseId: `c${course}`, kind: course === 0 ? "CERTIFICATE" : "BADGE", at: weekly(course) });
  }
  const almost = earned(events, quizzes);
  assert.equal(almost.get(platinumTrophy.id)?.earned, false);
  assert.deepEqual([...almost.values()].filter((trophy) => !trophy.earned).map(({ id }) => id), ["dat-ben-ik", platinumTrophy.id]);

  events.hasPhoto = true;
  const all = earned(events, quizzes);
  assert.ok([...all.values()].every((trophy) => trophy.earned));
  const latest = Math.max(...[...all.values()].flatMap((trophy) => (trophy.id !== platinumTrophy.id && trophy.earnedAt ? [trophy.earnedAt.getTime()] : [])));
  assert.equal(all.get(platinumTrophy.id)?.earnedAt?.getTime(), latest);
  assert.equal(computeLearnerStats(events, quizzes).trophies.length, trophyCatalog.length + 1);
});
