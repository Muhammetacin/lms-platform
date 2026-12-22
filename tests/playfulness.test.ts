import assert from "node:assert/strict";
import test from "node:test";
import { parsePlayfulness, resolvePlayfulness } from "../src/lib/playfulness-core.ts";
import { brusselsMonth } from "../src/lib/learner-trophy-core.ts";
import { parseLeaderboardPeriod, rankXpLeaderboard } from "../src/lib/learner-xp-core.ts";

test("a learner's own choice wins over the class; several classes fall back to calm (v1.4.10)", () => {
  assert.equal(resolvePlayfulness(null, []), "CALM");
  assert.equal(resolvePlayfulness(null, ["FESTIVE"]), "FESTIVE");
  assert.equal(resolvePlayfulness(null, ["FESTIVE", "CALM"]), "CALM");
  assert.equal(resolvePlayfulness(null, ["FESTIVE", "FESTIVE"]), "FESTIVE");
  assert.equal(resolvePlayfulness("CALM", ["FESTIVE"]), "CALM");
  assert.equal(resolvePlayfulness("FESTIVE", ["CALM"]), "FESTIVE");
  assert.equal(parsePlayfulness("FESTIVE"), "FESTIVE");
  assert.equal(parsePlayfulness("feest"), null);
  assert.equal(parsePlayfulness(undefined), null);
});

test("months follow Brussels time (v1.4.10)", () => {
  // 30 November 23:30 UTC is already 1 December in Brussels.
  assert.equal(brusselsMonth(new Date("2026-11-30T23:30:00Z")), brusselsMonth(new Date("2026-12-15T12:00:00Z")));
  assert.notEqual(brusselsMonth(new Date("2026-11-30T22:30:00Z")), brusselsMonth(new Date("2026-12-01T12:00:00Z")));
});

test("the leaderboard can rank this month (v1.4.10)", () => {
  assert.equal(parseLeaderboardPeriod("maand"), "month");
  assert.equal(parseLeaderboardPeriod("week"), "week");
  assert.equal(parseLeaderboardPeriod(undefined), "week");
  const members = [
    { id: "a", name: "Ada", xp: 300, board: { xp: 300, weekXp: 0, monthXp: 20 } },
    { id: "b", name: "Bo", xp: 100, board: { xp: 100, weekXp: 10, monthXp: 60 } },
    { id: "c", name: "Cem", xp: 50, board: { xp: 50, weekXp: 0, monthXp: 0 } },
  ];
  const { top } = rankXpLeaderboard(members, "month", "c", "nl-BE");
  assert.deepEqual(top.map(({ id, points, rank }) => [id, points, rank]), [["b", 60, 1], ["a", 20, 2]]);
});
