import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { requireDatabaseUrl } from "../src/lib/database-url.ts";
import { createPlatformAdmin } from "../src/lib/platform-admin-create.ts";

// First account in an empty (production) database. Prints neither the address nor a password.
const messages = {
  created: "The platform administrator account is ready. Choose a password through \"Wachtwoord vergeten?\" on the sign-in page.",
  already_configured: "This account already is the platform administrator. Nothing changed.",
  other_admin_exists: "Another account already is the platform administrator. Nothing changed.",
  account_exists: "This account already exists. Run db:configure-platform-admin instead. Nothing changed.",
  invalid_email: "Set LMS_PLATFORM_ADMIN_EMAIL to a valid email address.",
  invalid_name: "Set LMS_PLATFORM_ADMIN_NAME to the administrator's name (up to 120 characters).",
};

let db;
try {
  db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireDatabaseUrl() }) });
  const result = await createPlatformAdmin(db, { email: process.env.LMS_PLATFORM_ADMIN_EMAIL, name: process.env.LMS_PLATFORM_ADMIN_NAME });
  if (result === "created" || result === "already_configured") console.log(messages[result]);
  else {
    console.error(messages[result]);
    process.exitCode = 1;
  }
} catch {
  console.error("The platform administrator could not be created. Check the database connection and migrations.");
  process.exitCode = 1;
} finally {
  await db?.$disconnect();
}
