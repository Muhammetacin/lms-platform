"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError } from "@/lib/authorization-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { updateLeaderboardEnabled, updateOwnPlayfulness, updateOwnRewardsShared } from "@/lib/learning-settings-server";
import { parsePlayfulness } from "@/lib/playfulness-core";
import { getTenantContext } from "@/lib/tenant-context";

export type LearningSettingsResult = "saved" | "unchanged" | "invalid" | "forbidden" | "unauthenticated" | "unavailable";

async function schoolAdmin() {
  const tenant = await getTenantContext().catch(() => null);
  if (!tenant) return null;
  // De school kiest: directeur, schoolbeheerder en de platformbeheerder die de school opent.
  await requireOrganizationPermission(tenant.organizationId, "MANAGE_ORGANIZATION_SETTINGS");
  return tenant;
}

function failure(error: unknown): LearningSettingsResult {
  if (error instanceof AuthorizationError) return error.code === "unauthenticated" ? "unauthenticated" : error.code === "forbidden" ? "forbidden" : "unavailable";
  return "unavailable";
}

/** v1.4.10 (keuze 4): scorebord voor de hele school aan of uit. */
export async function saveLeaderboardSetting(form: FormData): Promise<LearningSettingsResult> {
  const value = form.get("enabled");
  if (value !== "true" && value !== "false") return "invalid";
  try {
    const tenant = await schoolAdmin();
    if (!tenant) return "unauthenticated";
    const result = await updateLeaderboardEnabled(tenant.organizationId, tenant.userId, value === "true");
    if (result === "not_found") return "forbidden";
    revalidatePath("/admin/teams");
    revalidatePath("/learn/leaderboard");
    return result;
  } catch (error) {
    return failure(error);
  }
}

/** v1.4.10 (keuze 3): de leerling kiest zelf rustig of feest, of volgt weer de klas ("CLASS"). */
export async function saveOwnPlayfulness(form: FormData): Promise<LearningSettingsResult> {
  const raw = form.get("playfulness");
  const choice = raw === "CLASS" ? null : parsePlayfulness(raw);
  if (raw !== "CLASS" && !choice) return "invalid";
  try {
    const tenant = await getTenantContext().catch(() => null);
    if (!tenant) return "unauthenticated";
    const result = await updateOwnPlayfulness(tenant.organizationId, tenant.userId, choice);
    if (result === "saved") revalidatePath("/learn", "layout");
    return result;
  } catch (error) {
    return failure(error);
  }
}

/** LMS-186 (#265): de leerling kiest of klasgenoten zijn trofeeën, badges en certificaten zien. */
export async function saveOwnRewardsShared(form: FormData): Promise<LearningSettingsResult> {
  const value = form.get("shared");
  if (value !== "true" && value !== "false") return "invalid";
  try {
    const tenant = await getTenantContext().catch(() => null);
    if (!tenant) return "unauthenticated";
    const result = await updateOwnRewardsShared(tenant.organizationId, tenant.userId, value === "true");
    if (result === "saved") {
      revalidatePath("/learn/profile");
      revalidatePath("/learn/profiles/[membershipId]", "page");
    }
    return result;
  } catch (error) {
    return failure(error);
  }
}
