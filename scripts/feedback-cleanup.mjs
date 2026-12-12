import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { FEEDBACK_ATTACHMENT_RETENTION_MONTHS, feedbackAttachmentCutoff } from "../src/lib/feedback-core.ts";
import { createPrismaFeedbackTriageStore } from "../src/lib/feedback-triage-prisma-store.ts";
import { requireDatabaseUrl } from "../src/lib/database-url.ts";

// LMS-144: wipes screenshots of tickets closed more than 6 months ago; the ticket text stays.
// Meant to run daily from a scheduled job. --dry-run only counts. Output never contains contents.
loadEnv({ path: [".env.local", ".env"] });

const dryRun = process.argv.includes("--dry-run");
let client;
try {
  const cutoff = feedbackAttachmentCutoff(new Date());
  client = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireDatabaseUrl() }) });
  const count = dryRun
    ? await client.feedbackAttachment.count({ where: { ticket: { closedAt: { lt: cutoff } } } })
    : await createPrismaFeedbackTriageStore(client).purgeAttachments(cutoff);
  process.stdout.write(`${dryRun ? "Would remove" : "Removed"} ${count} screenshot(s) of tickets closed more than ${FEEDBACK_ATTACHMENT_RETENTION_MONTHS} months ago (before ${cutoff.toISOString()}).\n`);
} catch {
  process.stderr.write("Feedback cleanup failed. Verify configuration and database availability.\n");
  process.exitCode = 1;
} finally {
  await client?.$disconnect();
}
