import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { requireDatabaseUrl } from "../src/lib/database-url.ts";
import { formatRetentionReport } from "../src/lib/retention-core.ts";
import { runRetentionCleanup } from "../src/lib/retention-prisma-store.ts";

// LMS-160 (#170): applies the approved retention terms (see docs/REGELS.md, bewaartermijnen).
// Meant to run daily from a scheduled job, next to db:audit-cleanup and db:feedback-cleanup.
// --dry-run only counts. The output never contains record contents.
loadEnv({ path: [".env.local", ".env"] });

const dryRun = process.argv.includes("--dry-run");
let client;
try {
  client = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireDatabaseUrl() }) });
  const counts = await runRetentionCleanup(client, new Date(), { dryRun });
  process.stdout.write(formatRetentionReport(counts, dryRun));
} catch {
  process.stderr.write("Retention cleanup failed. Verify configuration and database availability.\n");
  process.exitCode = 1;
} finally {
  await client?.$disconnect();
}
