import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { RELEASE_VERSION } from "../src/lib/release-version.ts";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("package.json, release-version.ts and the newest CHANGELOG entry carry the same version", () => {
  const newest = read("CHANGELOG.md").match(/^## (v\S+) — \d{4}-\d{2}-\d{2}$/m)?.[1];
  assert.equal(`v${JSON.parse(read("package.json")).version}`, RELEASE_VERSION, "package.json en src/lib/release-version.ts verschillen");
  assert.equal(newest, RELEASE_VERSION, "bovenste versie in CHANGELOG.md en src/lib/release-version.ts verschillen");
});
