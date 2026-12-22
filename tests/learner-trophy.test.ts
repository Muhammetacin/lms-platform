import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_EXCUSED_PER_YEAR, attendanceStreak, brusselsWeek, currentWeekStreak, computeLearnerStats, courseAwardTier, platinumTrophy, trophyCatalog, trophyXp, weekStreak, yearOfAttendance,
  yearPresentTrophy, type AttendanceStatus, type LearnerEvents,
} from "../src/lib/learner-trophy-core.ts";
import { xpRewards } from "../src/lib/learner-xp-core.ts";

const at = (iso: string) => new Date(iso);
const empty = (): LearnerEvents => ({ lessons: [], quizAttempts: [], taskSubmissions: [], awards: [], hasPhoto: false });
const earned = (events: LearnerEvents, quizzes = new Map<string, string[]>(), now = at("2026-12-09T12:00:00Z")) =>
  new Map(computeLearnerStats(events, quizzes, now).trophies.map((trophy) => [trophy.id, trophy]));

test("the trophy catalog has unique ids, three grades and Dutch and Turkish texts", () => {
  const ids = [...trophyCatalog.map(({ id }) => id), platinumTrophy.id, yearPresentTrophy.id];
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(trophyCatalog.map(({ grade }) => grade)), new Set(["BRONZE", "SILVER", "GOLD"]));
  for (const trophy of [...trophyCatalog, platinumTrophy, yearPresentTrophy]) {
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
  // Without the Klasboek its three trophies and the year platinum are not part of the case.
  assert.equal(computeLearnerStats(events, quizzes).trophies.length, trophyCatalog.filter((trophy) => !trophy.classbook).length + 1);
});

// LMS-166 (#194): attendance from the Klasboek.
const lessonDay = (index: number, start = Date.UTC(2025, 8, 1)) => new Date(start + index * 86_400_000 + 10 * 3_600_000);
const attendanceOf = (statuses: AttendanceStatus[], everyDays = 1) =>
  statuses.map((status, index) => ({ status, at: lessonDay(index * everyDays) }));

test("attendance gives 5 XP for present and 3 for late, never for absences or future lessons", () => {
  const events = { ...empty(), classbookEnabled: true, attendance: attendanceOf(["PRESENT", "LATE", "EXCUSED", "ABSENT"]) };
  events.attendance.push({ status: "PRESENT", at: at("2026-12-20T10:00:00Z") });
  const stats = computeLearnerStats(events, new Map(), at("2026-12-09T12:00:00Z"));
  assert.equal(xpRewards.attendedPresent, 5);
  assert.equal(xpRewards.attendedLate, 3);
  assert.equal(stats.baseXp, 8);
  // A lesson of today counts, whatever its start time.
  const today = { ...empty(), attendance: [{ status: "PRESENT" as const, at: at("2026-12-09T23:30:00Z") }] };
  assert.equal(computeLearnerStats(today, new Map(), at("2026-12-09T08:00:00Z")).baseXp, 5);
  // This week's attendance shows in the weekly XP.
  const week = { ...empty(), attendance: [{ status: "LATE" as const, at: at("2026-12-07T10:00:00Z") }] };
  assert.equal(computeLearnerStats(week, new Map(), at("2026-12-09T12:00:00Z")).weekXp, 3);
});

test("the leaderboard XP leaves out attendance and classbook trophies, and nothing else (LMS-181)", () => {
  const year = Array.from({ length: 54 }, () => "PRESENT" as const);
  const events = { ...empty(), lessons: [at("2026-12-08T10:00:00Z")], attendance: attendanceOf(year, 7) };
  const stats = computeLearnerStats(events, new Map(), at("2026-12-09T12:00:00Z"));
  const without = computeLearnerStats({ ...events, attendance: [] }, new Map(), at("2026-12-09T12:00:00Z"));
  const trophies = ["present", "trouwe-leerling", "altijd-paraat", yearPresentTrophy.id];
  assert.ok(trophies.every((id) => stats.trophies.find((trophy) => trophy.id === id)?.earned));
  assert.equal(stats.xp - stats.board.xp, 54 * 5 + 15 + 40 + 100 + 300);
  assert.deepEqual(stats.board, { xp: without.xp, weekXp: without.weekXp, monthXp: without.monthXp });
});

test("classbook trophies only show when the school has the Klasboek or the learner has attendance", () => {
  const ids = (events: LearnerEvents) => computeLearnerStats(events, new Map(), at("2026-12-09T12:00:00Z")).trophies.map(({ id }) => id);
  const classbookIds = ["present", "trouwe-leerling", "altijd-paraat", yearPresentTrophy.id];
  assert.ok(classbookIds.every((id) => !ids(empty()).includes(id)));
  assert.ok(classbookIds.every((id) => ids({ ...empty(), classbookEnabled: true }).includes(id)));
  assert.ok(classbookIds.every((id) => ids({ ...empty(), attendance: attendanceOf(["ABSENT"]) }).includes(id)));
  assert.equal(ids({ ...empty(), classbookEnabled: true }).at(-1), yearPresentTrophy.id);
  // The trophy case runs from bronze to gold, with the classbook trophies among their grade.
  const grades = computeLearnerStats({ ...empty(), classbookEnabled: true }, new Map()).trophies.map(({ grade }) => grade);
  const order = ["BRONZE", "SILVER", "GOLD", "PLATINUM"];
  assert.deepEqual(grades, [...grades].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
});

test("Present counts attended lessons; runs break on an unexcused absence and skip excused ones", () => {
  const nine: AttendanceStatus[] = [...Array(9).fill("PRESENT"), "ABSENT", "LATE"];
  const statuses = earned({ ...empty(), attendance: attendanceOf(nine) });
  assert.deepEqual(statuses.get("present")?.earnedAt, lessonDay(10));
  assert.equal(statuses.get("trouwe-leerling")?.earned, false);

  const excused: AttendanceStatus[] = [...Array(5).fill("PRESENT"), "EXCUSED", ...Array(5).fill("LATE")];
  assert.deepEqual(attendanceStreak(attendanceOf(excused), 10), { at: lessonDay(10) });
  const broken: AttendanceStatus[] = [...Array(5).fill("PRESENT"), "ABSENT", ...Array(9).fill("PRESENT")];
  assert.equal(attendanceStreak(attendanceOf(broken), 10), null);
  const thirty = attendanceOf(Array(30).fill("PRESENT"));
  assert.deepEqual(earned({ ...empty(), attendance: thirty }).get("altijd-paraat")?.earnedAt, lessonDay(29));
  assert.equal(earned({ ...empty(), attendance: thirty.slice(1) }).get("altijd-paraat")?.earned, false);
});

test("Een jaar lang present needs every lesson attended for a year; an unexcused absence restarts it", () => {
  // Weekly lessons from 1 September 2025: 53 lessons span 364 days, the 54th reaches a full year.
  const weekly = (statuses: AttendanceStatus[]) => attendanceOf(statuses, 7);
  assert.equal(yearOfAttendance(weekly(Array(53).fill("PRESENT"))), null);
  assert.deepEqual(yearOfAttendance(weekly([...Array(53).fill("PRESENT"), "LATE"])), { at: lessonDay(53 * 7) });
  assert.equal(yearOfAttendance(weekly([...Array(20).fill("PRESENT"), "ABSENT", ...Array(33).fill("PRESENT")])), null);
  assert.deepEqual(
    yearOfAttendance(weekly(["ABSENT", ...Array(54).fill("PRESENT")])),
    { at: lessonDay(54 * 7) },
  );
  // Calendar days count, not hours: 364 days later is not yet a year, 365 days is.
  const pair = (days: number) => [
    { status: "PRESENT" as const, at: at("2025-09-01T00:00:00Z"), startTime: "08:00" },
    { status: "PRESENT" as const, at: new Date(Date.UTC(2025, 8, 1) + days * 86_400_000), startTime: "20:00" },
  ];
  assert.equal(yearOfAttendance(pair(364)), null);
  assert.ok(yearOfAttendance(pair(365)));
  const stats = computeLearnerStats({ ...empty(), attendance: weekly(Array(54).fill("PRESENT")) }, new Map(), at("2026-12-09T12:00:00Z"));
  const year = stats.trophies.find(({ id }) => id === yearPresentTrophy.id);
  assert.equal(year?.earned, true);
  assert.equal(year?.grade, "PLATINUM");
  // The general platinum does not need the year trophy, but does need the classbook bronze, silver and gold.
  assert.equal(stats.trophies.find(({ id }) => id === platinumTrophy.id)?.earned, false);
});

test("Een jaar lang present allows six excused absences in the year, not seven (LMS-182)", () => {
  const weekly = (statuses: AttendanceStatus[]) => attendanceOf(statuses, 7);
  const year = (excusedAt: number[], length = 54) => weekly(Array.from({ length }, (_, index) => (excusedAt.includes(index) ? "EXCUSED" : "PRESENT")));
  assert.equal(MAX_EXCUSED_PER_YEAR, 6);
  assert.deepEqual(yearOfAttendance(year([5, 10, 15, 20, 25, 30])), { at: lessonDay(53 * 7) });
  assert.equal(yearOfAttendance(year([5, 10, 15, 20, 25, 30, 35])), null);
  // After the seventh, the year runs from the first lesson after the oldest excused absence (lesson 6).
  assert.deepEqual(yearOfAttendance(year([5, 10, 15, 20, 25, 30, 35], 70)), { at: lessonDay((6 + 53) * 7) });
  // Excused before the first attended lesson does not use up the six.
  assert.deepEqual(yearOfAttendance(year([0, 10, 15, 20, 25, 30, 35], 55)), { at: lessonDay(54 * 7) });
  // The trophy is earned in a lesson the learner attended, never on an excused day.
  assert.deepEqual(yearOfAttendance(year([53], 55)), { at: lessonDay(54 * 7) });
  // An unexcused absence still breaks the year, whatever was excused.
  const broken = year([5]);
  broken[30]!.status = "ABSENT";
  assert.equal(yearOfAttendance(broken), null);
});

test("v1.4.12: weeks in a row count up to this week, or last week while this week is still empty", () => {
  // Wednesday 16 December 2026, Brussels.
  const now = new Date("2026-12-16T10:00:00Z");
  const at = (iso: string) => new Date(iso);
  assert.equal(currentWeekStreak([], now), 0);
  assert.equal(currentWeekStreak([at("2026-12-14T09:00:00Z")], now), 1);
  // Three weeks running, the last one being this week.
  assert.equal(currentWeekStreak([at("2026-11-30T09:00:00Z"), at("2026-12-07T09:00:00Z"), at("2026-12-15T09:00:00Z")], now), 3);
  // This week still empty: the run up to last week still counts.
  assert.equal(currentWeekStreak([at("2026-11-30T09:00:00Z"), at("2026-12-12T09:00:00Z")], now), 2);
  // A gap of a whole week breaks the run.
  assert.equal(currentWeekStreak([at("2026-11-23T09:00:00Z"), at("2026-12-14T09:00:00Z")], now), 1);
  assert.equal(currentWeekStreak([at("2026-11-30T09:00:00Z")], now), 0);
  // Activity in the future never counts.
  assert.equal(currentWeekStreak([at("2026-12-20T09:00:00Z")], now), 0);
});
