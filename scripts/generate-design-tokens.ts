// Kademe 2.0 (LMS-168, #207): schrijft src/app/tokens.generated.css uit src/lib/design-tokens.ts.
// Uitvoeren: pnpm tokens:generate (schrijft) of pnpm tokens:check (faalt als het bestand verouderd is).
import { readFileSync, writeFileSync } from "node:fs";
import { renderTokenCss } from "../src/lib/design-tokens.ts";

const output = new URL("../src/app/tokens.generated.css", import.meta.url);
const css = renderTokenCss();

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(output, "utf8");
  } catch {
    // ontbreekt: verouderd
  }
  if (current !== css) {
    console.error("src/app/tokens.generated.css is out of date. Run `pnpm tokens:generate`.");
    process.exit(1);
  }
  console.log("Design tokens stylesheet is up to date.");
} else {
  writeFileSync(output, css);
  console.log("Wrote src/app/tokens.generated.css");
}
