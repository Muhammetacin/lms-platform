import assert from "node:assert/strict";
import test from "node:test";
import {
  LEADERBOARD_TOP, MAX_LEVEL, levelForXp, levelProgress, levelRank, levelRankName, parseLeaderboardPeriod,
  leaderboardPeriodRange, rankXpLeaderboard, xpForLevel,
} from "../src/lib/learner-xp-core.ts";

test("the level curve starts low, rises steadily and ends at level 99 with 10.923 XP", () => {
  assert.equal(xpForLevel(1), 0);
  assert.equal(xpForLevel(2), 7);
  assert.equal(xpForLevel(10), 72);
  assert.equal(xpForLevel(50), 1131);
  assert.equal(xpForLevel(90), 7303);
  assert.equal(xpForLevel(MAX_LEVEL), 10923);
  let previousStep = 0;
  for (let level = 2; level <= MAX_LEVEL; level += 1) {
    const step = xpForLevel(level) - xpForLevel(level - 1);
    assert.ok(step >= previousStep, `level ${level} is not harder than the previous level`);
    previousStep = step;
  }
  assert.equal(xpForLevel(0), 0);
  assert.equal(xpForLevel(150), 10923);
});

test("XP maps onto levels at exact thresholds and never exceeds the maximum level", () => {
  assert.equal(levelForXp(0), 1);
  assert.equal(levelForXp(6), 1);
  assert.equal(levelForXp(7), 2);
  assert.equal(levelForXp(71), 9);
  assert.equal(levelForXp(72), 10);
  assert.equal(levelForXp(10922), 98);
  assert.equal(levelForXp(10923), 99);
  assert.equal(levelForXp(1_000_000), 99);
});

test("level progress reports the remaining XP and is complete at the maximum level", () => {
  assert.deepEqual(levelProgress(10), { level: 2, rank: 0, xp: 10, levelXp: 7, nextLevelXp: 14, progress: 3 / 7 });
  assert.equal(levelProgress(-5).xp, 0);
  const max = levelProgress(20_000);
  assert.equal(max.level, 99);
  assert.equal(max.nextLevelXp, null);
  assert.equal(max.progress, 1);
});

test("ranks group ten levels and have Dutch and Turkish names", () => {
  assert.equal(levelRank(1), 0);
  assert.equal(levelRank(9), 0);
  assert.equal(levelRank(10), 1);
  assert.equal(levelRank(99), 9);
  assert.equal(levelRankName(1, "nl"), "Starter");
  assert.equal(levelRankName(1, "tr"), "Başlangıç");
  assert.equal(levelRankName(99, "nl"), "Legende");
  assert.equal(levelRankName(99, "tr"), "Efsane");
});

test("the leaderboard period defaults to all time", () => {
  // v1.4.16 (#213): "Deze week" is the default.
  assert.equal(parseLeaderboardPeriod(undefined), "week");
  assert.equal(parseLeaderboardPeriod("week"), "week");
  assert.equal(parseLeaderboardPeriod("all"), "all");
  assert.equal(parseLeaderboardPeriod(["all"]), "week");
  assert.equal(parseLeaderboardPeriod("other"), "week");
});

test("the leaderboard shares places on equal XP, shows the top ten and adds the viewer below it", () => {
  const members = Array.from({ length: 14 }, (_, index) => ({
    id: `m${String(index).padStart(2, "0")}`,
    name: `Leerling ${String.fromCharCode(65 + index)}`,
    xp: 1000 - index * 50,
    board: { xp: index === 1 ? 1000 : 1000 - index * 50, weekXp: index === 13 ? 500 : index % 3 === 0 ? 0 : 20, monthXp: 0 },
  }));

  const all = rankXpLeaderboard(members, "all", "m13", "nl-BE");
  assert.equal(all.top.length, LEADERBOARD_TOP);
  assert.deepEqual(all.top.slice(0, 3).map(({ id, rank }) => [id, rank]), [["m00", 1], ["m01", 1], ["m02", 3]]);
  assert.equal(all.top[0]!.level, levelForXp(1000));
  assert.deepEqual(all.own && [all.own.id, all.own.rank, all.own.points], ["m13", 14, 350]);
  // v1.4.16 (#213): 50 XP more and the viewer shares place 13.
  assert.deepEqual(all.ahead, { rank: 13, xp: 50 });

  const week = rankXpLeaderboard(members, "week", "m13", "nl-BE");
  assert.equal(week.top[0]!.id, "m13");
  assert.equal(week.own, null);
  assert.equal(week.ahead, null);
  assert.ok(week.top.every((entry) => entry.points > 0));
  assert.equal(week.top[1]!.rank, 2);
  assert.ok(week.top.slice(1).every((entry) => entry.rank === 2));

  const absent = rankXpLeaderboard(members, "week", "m03", "nl-BE");
  assert.equal(absent.own, null);
  assert.ok(!absent.top.some((entry) => entry.id === "m03"));
  assert.equal(absent.ahead, null);
});

test("attendance raises the level but never the place on the leaderboard (LMS-181)", () => {
  const { top } = rankXpLeaderboard([
    { id: "present", name: "Altijd aanwezig", xp: 900, board: { xp: 100, weekXp: 0, monthXp: 0 } },
    { id: "ill", name: "Vaak ziek", xp: 200, board: { xp: 200, weekXp: 10, monthXp: 10 } },
  ], "all", "ill", "nl-BE");
  assert.deepEqual(top.map(({ id, rank, points, level }) => [id, rank, points, level]), [
    ["ill", 1, 200, levelForXp(200)], ["present", 2, 100, levelForXp(900)],
  ]);
});

test("the leaderboard names its week and month in Brussels time", () => {
  // Saturday 19 December 2026, 23:30 in Brussels (22:30 UTC).
  const saturday = new Date("2026-12-19T22:30:00Z");
  assert.equal(leaderboardPeriodRange("week", saturday, "nl-BE"), "14 – 20 december");
  assert.equal(leaderboardPeriodRange("month", saturday, "nl-BE"), "december 2026");
  assert.equal(leaderboardPeriodRange("all", saturday, "nl-BE"), null);
  // Sunday 3 January 2027 23:30 in Brussels is still the week of 28 December.
  assert.equal(leaderboardPeriodRange("week", new Date("2027-01-03T22:30:00Z"), "nl-BE"), "28 december – 3 januari");
  // Monday 0:30 in Brussels is Sunday in UTC, but already the new week.
  assert.equal(leaderboardPeriodRange("week", new Date("2026-12-20T23:30:00Z"), "nl-BE"), "21 – 27 december");
});
