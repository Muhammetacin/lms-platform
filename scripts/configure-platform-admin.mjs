import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { requireDatabaseUrl } from "../src/lib/database-url.ts";

const email = process.env.LMS_PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
if (!email) {
  console.error("Set LMS_PLATFORM_ADMIN_EMAIL to the designated LMS login before configuring platform administration.");
  process.exitCode = 1;
} else {
  let db;
  try {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireDatabaseUrl() }) });
    const result = await db.user.updateMany({
      where: { email, passwordCredential: { isNot: null } },
      data: { platformAdmin: true },
    });
    if (result.count !== 1) {
      console.error("The designated platform administrator account does not exist or is not activated.");
      process.exitCode = 1;
    } else {
      console.log("The designated platform administrator is configured.");
    }
  } catch {
    console.error("Platform administrator configuration failed. Check the database and any existing platform administrator.");
    process.exitCode = 1;
  } finally {
    await db?.$disconnect();
  }
}
