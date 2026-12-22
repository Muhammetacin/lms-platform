import assert from "node:assert/strict";
import test from "node:test";
import { calendarDaysBetween, platformGreeting, relativeDaysLabel, summarizePlatformSchools } from "../src/lib/platform-start-core.ts";

test("the platform start counts schools without the archived ones and lists inactive schools oldest first (v1.4.35)", () => {
  const summary = summarizePlatformSchools([
    { name: "Yıldız", archived: false, inactiveAt: null, learnerCount: 38 },
    { name: "Ufuk", archived: false, inactiveAt: new Date("2026-11-28T10:00:00Z"), learnerCount: 12 },
    { name: "Leerhuis", archived: false, inactiveAt: new Date("2026-11-02T10:00:00Z"), learnerCount: 46 },
    { name: "Oud", archived: true, inactiveAt: new Date("2026-01-01T10:00:00Z"), learnerCount: 99 },
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.active, 1);
  assert.deepEqual(summary.inactive.map((school) => school.name), ["Leerhuis", "Ufuk"]);
  assert.equal(summary.learners, 96);
});

test("the greeting follows the hour in Brussels, in Dutch and Turkish (v1.4.35)", () => {
  assert.equal(platformGreeting(new Date("2026-12-22T08:30:00Z"), "nl"), "Goedemorgen");
  assert.equal(platformGreeting(new Date("2026-12-22T11:00:00Z"), "nl"), "Goedemiddag");
  assert.equal(platformGreeting(new Date("2026-12-22T17:30:00Z"), "tr"), "İyi akşamlar");
  assert.equal(platformGreeting(new Date("2026-12-22T01:00:00Z"), "nl"), "Goedenavond");
});

test("relative days count calendar days in Brussels, not 24-hour blocks (v1.4.35)", () => {
  const now = new Date("2026-12-22T08:00:00Z");
  assert.equal(calendarDaysBetween(new Date("2026-12-21T22:30:00Z"), now), 1);
  assert.equal(calendarDaysBetween(new Date("2026-12-22T07:00:00Z"), now), 0);
  assert.equal(calendarDaysBetween(new Date("2026-12-23T07:00:00Z"), now), 0);
  assert.equal(relativeDaysLabel(new Date("2026-12-19T12:00:00Z"), now, "nl"), "3 dagen geleden");
  assert.equal(relativeDaysLabel(new Date("2026-12-21T12:00:00Z"), now, "tr"), "dün");
  assert.equal(relativeDaysLabel(now, now, "nl"), "vandaag");
});
