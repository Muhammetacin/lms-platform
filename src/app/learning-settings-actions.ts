"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError } from "@/lib/authorization-core";
import { requireOrganizationPermission } from "@/lib/authorization";
import { updateClassPlayfulness, updateLeaderboardEnabled, updateOwnPlayfulness } from "@/lib/learning-settings-server";
import { parsePlayfulness } from "@/lib/playfulness-core";
import { getTenantContext } from "@/lib/tenant-context";
import { isOrganizationId } from "@/lib/organization-selection";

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

/** v1.4.10 (keuze 3): standaard speelsheid van een klas. */
export async function saveClassPlayfulness(form: FormData): Promise<LearningSettingsResult> {
  const teamId = form.get("teamId");
  const playfulness = parsePlayfulness(form.get("playfulness"));
  if (typeof teamId !== "string" || !isOrganizationId(teamId) || !playfulness) return "invalid";
  try {
    const tenant = await schoolAdmin();
    if (!tenant) return "unauthenticated";
    const result = await updateClassPlayfulness(tenant.organizationId, tenant.userId, teamId, playfulness);
    if (result === "not_found") return "invalid";
    revalidatePath("/admin/teams");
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
