import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { hashPassword } from "../src/lib/auth-core.ts";
import { DEMO_SCHOOL } from "../src/lib/demo-seed-content.ts";
import { buildDemoPlan, demoAccounts, DemoSeedError, readDemoSeedConfig } from "../src/lib/demo-seed-core.ts";
import { writeDemoSchool } from "../src/lib/demo-seed-prisma-store.ts";

loadEnv({ path: [".env.local", ".env"] });

/** LMS-139: rebuilds the demo school. Sends no e-mail and never prints the password. */
async function main() {
  const config = readDemoSeedConfig(process.env);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new DemoSeedError("DATABASE_URL is required.");

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const summary = await writeDemoSchool(db, buildDemoPlan(new Date()), await hashPassword(config.password));
    console.log(`${summary.replaced ? "Demo school rebuilt" : "Demo school created"}: ${DEMO_SCHOOL.name} (${DEMO_SCHOOL.slug})`);
    console.log(`${summary.classes} classes, ${summary.courses} courses, ${summary.lessons} lessons, ${summary.attempts} quiz attempts, ${summary.submissions} task submissions, ${summary.awards} badges/certificates, ${summary.classBadgeAwards} class badges, ${summary.classSessions} Klasboek lessons.`);
    console.log("Accounts (password: DEMO_SEED_PASSWORD):");
    for (const account of demoAccounts()) console.log(`  ${account.role.padEnd(6)} ${account.email}  ${account.name}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof DemoSeedError) console.error(error.message);
  else console.error("Demo seed failed. Check the database connection and migration state.", error instanceof Error ? error.message : "");
  process.exitCode = 1;
});
