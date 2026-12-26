import assert from "node:assert/strict";
import test from "node:test";
import { ORGANIZATION_PERMISSION_ROLES } from "../src/lib/authorization-core.ts";
import { ClassAttendanceStatus } from "../src/generated/prisma/enums.ts";
import {
  CLASSBOOK_LIMITS,
  addDays,
  attendedClass,
  brusselsToday,
  canRecordAttendance,
  classAttendanceStatusLabel,
  classAttendanceStatuses,
  openHomework,
  parseIsoDate,
  readClassAttendanceEntries,
  readClassSessionInput,
  weekRange,
  weekStartOf,
} from "../src/lib/classbook-core.ts";

const learner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";

test("the attendance statuses match the database enum and have NL and TR labels", () => {
  assert.deepEqual([...classAttendanceStatuses], Object.values(ClassAttendanceStatus));
  for (const status of classAttendanceStatuses) {
    assert.ok(classAttendanceStatusLabel(status, "nl"));
    assert.ok(classAttendanceStatusLabel(status, "tr"));
  }
  assert.equal(classAttendanceStatusLabel("EXCUSED", "nl"), "Gewettigd afwezig");
  assert.deepEqual(classAttendanceStatuses.filter(attendedClass), ["PRESENT", "LATE"]);
});

test("teachers keep the classbook; only school administrators delete a lesson with attendance", () => {
  assert.equal(ORGANIZATION_PERMISSION_ROLES.MANAGE_CLASSBOOK, "COACH");
  assert.equal(ORGANIZATION_PERMISSION_ROLES.DELETE_RECORDED_CLASS_SESSION, "ADMIN");
});

test("dates are real calendar days and weeks run Monday to Sunday", () => {
  assert.equal(parseIsoDate("2026-12-19"), "2026-12-19");
  assert.equal(parseIsoDate("2026-02-30"), null);
  assert.equal(parseIsoDate("19-12-2026"), null);
  assert.equal(parseIsoDate(20261219), null);
  // Saturday 19 and Sunday 20 December 2026 belong to the week of Monday 14 December.
  assert.equal(weekStartOf("2026-12-19"), "2026-12-14");
  assert.equal(weekStartOf("2026-12-20"), "2026-12-14");
  assert.equal(weekStartOf("2026-12-21"), "2026-12-21");
  assert.deepEqual(weekRange("2026-12-31"), { start: "2026-12-28", end: "2027-01-03" });
  assert.equal(addDays("2026-12-28", 7), "2027-01-04");
});

test("attendance can be recorded from the lesson day on, in Brussels time", () => {
  // 23:30 UTC on 19 December is already 20 December in Brussels.
  const now = new Date("2026-12-19T23:30:00Z");
  assert.equal(brusselsToday(now), "2026-12-20");
  assert.equal(canRecordAttendance("2026-12-20", now), true);
  assert.equal(canRecordAttendance("2026-12-13", now), true);
  assert.equal(canRecordAttendance("2026-12-21", now), false);
});

test("a lesson needs a date and topic; text is trimmed and length-checked", () => {
  const ok = readClassSessionInput({ date: "2026-12-19", startTime: "10:30", topic: "  Sura Al-Fatiha  ", summary: " Geoefend ", homework: "" });
  assert.deepEqual(ok, { ok: true, value: { date: "2026-12-19", startTime: "10:30", topic: "Sura Al-Fatiha", summary: "Geoefend", homework: null, homeworkModuleId: null } });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "Les" }), { ok: true, value: { date: "2026-12-19", startTime: null, topic: "Les", summary: null, homework: null, homeworkModuleId: null } });
  assert.deepEqual(readClassSessionInput({ date: "x", topic: "Les" }), { ok: false, field: "date" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", startTime: "25:00", topic: "Les" }), { ok: false, field: "startTime" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "   " }), { ok: false, field: "topic" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "x".repeat(CLASSBOOK_LIMITS.topicMax + 1) }), { ok: false, field: "topic" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "Les", summary: "x".repeat(CLASSBOOK_LIMITS.summaryMax + 1) }), { ok: false, field: "summary" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "Les", homework: 5 }), { ok: false, field: "homework" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "Les", homeworkModuleId: "week 3" }), { ok: false, field: "homeworkModuleId" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "Les\u0000" }), { ok: false, field: "topic" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "Les\n2" }), { ok: false, field: "topic" });
  assert.deepEqual(readClassSessionInput({ date: "2026-12-19", topic: "Les", summary: "a\u0000b" }), { ok: false, field: "summary" });
  assert.equal(readClassSessionInput({ date: "2026-12-19", topic: "Les", summary: "Regel 1\nRegel 2" }).ok, true, "line breaks stay allowed in the note");
});

test("an attendance list names each learner once with a known status", () => {
  assert.deepEqual(readClassAttendanceEntries([
    { membershipId: learner, status: "PRESENT" },
    { membershipId: other, status: "EXCUSED", note: " Ziek gemeld " },
  ]), [
    { membershipId: learner, status: "PRESENT", note: null },
    { membershipId: other, status: "EXCUSED", note: "Ziek gemeld" },
  ]);
  assert.equal(readClassAttendanceEntries([{ membershipId: learner.toUpperCase(), status: "PRESENT" }])?.[0]?.membershipId, learner, "ids are lowercased");
  assert.equal(readClassAttendanceEntries([]), null);
  assert.equal(readClassAttendanceEntries([{ membershipId: learner, status: "PRESENT" }, { membershipId: learner.toUpperCase(), status: "LATE" }]), null);
  assert.equal(readClassAttendanceEntries([{ membershipId: learner, status: "HERE" }]), null);
  assert.equal(readClassAttendanceEntries([{ membershipId: "abc", status: "PRESENT" }]), null);
  assert.equal(readClassAttendanceEntries([{ membershipId: learner, status: "ABSENT", note: "x".repeat(CLASSBOOK_LIMITS.noteMax + 1) }]), null);
  assert.equal(readClassAttendanceEntries(Array.from({ length: CLASSBOOK_LIMITS.attendanceBatchMax + 1 }, () => ({}))), null);
});

test("homework stays open until the class has had its next lesson", () => {
  const team = { id: "a", name: "Klas A" };
  const lesson = (date: string, homework: string | null, from = team) =>
    ({ id: date + from.id, team: from, date, startTime: null, topic: "Les", summary: null, homework, homeworkModule: null, attendance: null });
  const open = (today: string, sessions: ReturnType<typeof lesson>[], teams = [team]) =>
    openHomework({ sessions, teams, today }).map((session) => session.homework);
  const saturdays = [lesson("2026-12-19", "Oud"), lesson("2026-12-26", null), lesson("2027-01-02", "Te vroeg")];
  assert.deepEqual(open("2026-12-19", saturdays), ["Oud"]);
  assert.deepEqual(open("2026-12-21", saturdays), ["Oud"], "still there on Monday");
  assert.deepEqual(open("2026-12-26", saturdays), ["Oud"], "stays on the day of the next lesson");
  assert.deepEqual(open("2026-12-27", saturdays), [], "gone once the next lesson has passed");
  assert.deepEqual(open("2027-01-02", saturdays), ["Te vroeg"], "new homework shows on the lesson day");
  const other = { id: "b", name: "Klas B" };
  assert.deepEqual(open("2026-12-21", [...saturdays, lesson("2026-12-20", "Klas B", other)], [team, other]), ["Oud", "Klas B"]);
  assert.deepEqual(open("2026-12-21", [lesson("2026-12-20", "Klas B", other)]), [], "not from a class the learner has left");
});
