import assert from "node:assert/strict";
import test from "node:test";
import { csvCell, readReportPeriod, reportPeriodStart, reportWeekStarts } from "../src/lib/reporting-core.ts";

const local = (year: number, month: number, day: number) => new Date(year, month - 1, day);

test("report period: this month or the school year from 1 September", () => {
  assert.equal(readReportPeriod({}), "month");
  assert.equal(readReportPeriod({ period: "schoolYear" }), "schoolYear");
  assert.equal(readReportPeriod({ period: ["schoolYear"] }), "month");
  assert.deepEqual(reportPeriodStart(local(2026, 12, 19), "month"), local(2026, 12, 1));
  assert.deepEqual(reportPeriodStart(local(2026, 12, 19), "schoolYear"), local(2026, 9, 1));
  assert.deepEqual(reportPeriodStart(local(2027, 3, 5), "schoolYear"), local(2026, 9, 1));
  assert.deepEqual(reportPeriodStart(local(2026, 9, 1), "schoolYear"), local(2026, 9, 1));
});

test("report weeks start on Monday, oldest first, ending with the current week", () => {
  // 19 december 2026 is een zaterdag; zondag hoort nog bij dezelfde week.
  assert.deepEqual(reportWeekStarts(local(2026, 12, 19)), [
    local(2026, 11, 16), local(2026, 11, 23), local(2026, 11, 30), local(2026, 12, 7), local(2026, 12, 14),
  ]);
  assert.deepEqual(reportWeekStarts(local(2026, 12, 20), 1), [local(2026, 12, 14)]);
  assert.deepEqual(reportWeekStarts(local(2026, 12, 21), 1), [local(2026, 12, 21)]);
});

test("CSV cells are quoted and never read as a formula", () => {
  assert.equal(csvCell("Koran \"lezen\""), "\"Koran \"\"lezen\"\"\"");
  assert.equal(csvCell("=HYPERLINK(1)"), "\"'=HYPERLINK(1)\"");
  assert.equal(csvCell("-1+1"), "\"'-1+1\"");
  assert.equal(csvCell("@som"), "\"'@som\"");
  assert.equal(csvCell(-3), "\"-3\"");
  assert.equal(csvCell(null), "");
});
