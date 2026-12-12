import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { auditRetentionCutoff, readAuditRetentionDays } from "../src/lib/audit-log-core.ts";
import { purgeExpiredAuditEvents } from "../src/lib/audit-log-prisma-store.ts";
import { requireDatabaseUrl } from "../src/lib/database-url.ts";

// Removes audit events older than the approved retention (default 365 days,
// AUDIT_RETENTION_DAYS overrides). Meant to run daily from a scheduled job.
// --dry-run only counts. The output never contains record contents.
loadEnv({ path: [".env.local", ".env"] });

const dryRun = process.argv.includes("--dry-run");
let client;
try {
  const retentionDays = readAuditRetentionDays(process.env.AUDIT_RETENTION_DAYS);
  const cutoff = auditRetentionCutoff(new Date(), retentionDays);
  client = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireDatabaseUrl() }) });
  const count = dryRun
    ? await client.auditEvent.count({ where: { createdAt: { lt: cutoff } } })
    : await purgeExpiredAuditEvents(client, cutoff);
  process.stdout.write(`${dryRun ? "Would remove" : "Removed"} ${count} audit event(s) older than ${retentionDays} days (before ${cutoff.toISOString()}).\n`);
} catch (error) {
  // Database errors can mention connection details, so only configuration errors are shown.
  const configError = error instanceof Error && error.message.startsWith("AUDIT_RETENTION_DAYS");
  process.stderr.write(`Audit cleanup failed. ${configError ? error.message : "Verify configuration and database availability."}\n`);
  process.exitCode = 1;
} finally {
  await client?.$disconnect();
}
