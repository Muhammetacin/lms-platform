import "server-only";
import { isProductionDeployment } from "@/lib/deployment-environment";
import { createTwoFactorStore, isTwoFactorSetupRequired } from "@/lib/two-factor-prisma-store";
import { twoFactorKey } from "@/lib/two-factor-core";

export async function getTwoFactorStore() {
  const { db } = await import("@/lib/db");
  return createTwoFactorStore(db, () => twoFactorKey({ production: process.env.NODE_ENV === "production", secret: process.env.LOGIN_RATE_LIMIT_SECRET }));
}

export async function twoFactorSetupRequired(userId: string) {
  const { db } = await import("@/lib/db");
  return isTwoFactorSetupRequired(db, userId, isProductionDeployment(process.env));
}
