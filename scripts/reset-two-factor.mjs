import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { requireDatabaseUrl } from "../src/lib/database-url.ts";

// LMS-189 (#268): way back in when the phone and the recovery codes are both lost. Needs access to the server.
const email = process.env.LMS_PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
if (!email) {
  console.error("Set LMS_PLATFORM_ADMIN_EMAIL to the platform administrator's login before resetting two-factor sign-in.");
  process.exitCode = 1;
} else {
  let db;
  try {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireDatabaseUrl() }) });
    const { count } = await db.twoFactorCredential.deleteMany({ where: { user: { email } } });
    console.log(count === 1 ? "Two-factor sign-in is off. Turn it on again after signing in." : "Two-factor sign-in was not on for this account.");
  } catch {
    console.error("Two-factor sign-in could not be reset. Check the database connection.");
    process.exitCode = 1;
  } finally {
    await db?.$disconnect();
  }
}
