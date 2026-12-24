import { zonnewijzerSchool } from "./demo-seed-content-nl.ts";
import { cinarSchool } from "./demo-seed-content-tr.ts";
import { yildizSchool, type DemoSchool } from "./demo-seed-content.ts";

/** Every demo school the seed can build; DEMO_SEED_CONFIRM picks one by its slug. */
export const demoSchools: readonly DemoSchool[] = [yildizSchool, cinarSchool, zonnewijzerSchool];
