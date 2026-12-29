"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { changeOrganization, type OrganizationChange } from "@/lib/organization-directory";
import { organizationMembershipStore } from "@/lib/organization-membership-store";
import { isOrganizationId, organizationSelectionCookie } from "@/lib/organization-selection";
import { wipeOrganization } from "@/lib/organization-wipe";
import { parseOrganizationSettingsUpdate } from "@/lib/organization-settings-core";
import { logFailure } from "@/lib/log-failure";

async function setSelection(id: string) {
  (await cookies()).set(organizationSelectionCookie, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

function parseChange(operation: FormDataEntryValue | null, id: unknown, submittedName: unknown): OrganizationChange | { kind: "wipe"; id: string; confirmation: string } | null {
  const name = parseOrganizationSettingsUpdate({ name: submittedName })?.name;
  if (operation === "create" && name) return { kind: "create", name };
  if (!isOrganizationId(id)) return null;
  if (operation === "rename" && name) return { kind: "rename", id, name };
  if ((operation === "archive" || operation === "wipe") && typeof submittedName === "string" && submittedName.length <= 240) {
    return { kind: operation, id, confirmation: submittedName };
  }
  if (operation === "deactivate" || operation === "reactivate") return { kind: operation, id };
  if (operation === "restore") return { kind: "restore", id };
  if (operation === "enable_classbook" || operation === "disable_classbook"
    || operation === "enable_two_factor" || operation === "disable_two_factor") return { kind: operation, id };
  return null;
}

export async function selectOrganization(form: FormData) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const id = form.get("organizationId");
  if (!isOrganizationId(id)) redirect("/organizations?status=forbidden");
  const role = await organizationMembershipStore.findOrganizationRole(user.id, id);
  if (!role) redirect("/organizations?status=forbidden");

  await setSelection(id);
  redirect(role === "MEMBER" ? "/learn" : "/admin");
}

export async function saveOrganization(form: FormData) {
  const user = await getAuthenticatedUser();
  if (!user) return "unauthenticated";

  const change = parseChange(form.get("operation"), form.get("organizationId"), form.get("name"));
  if (!change) return "invalid";
  const result = await (change.kind === "wipe"
    ? wipeOrganization(db, user.id, change.id, change.confirmation)
    : changeOrganization(user.id, change)).catch((error: unknown) => {
    logFailure("Organization management request could not be completed.", error);
    return "unavailable" as const;
  });
  if (typeof result === "object") {
    await setSelection(result.organizationId);
    revalidatePath("/organizations");
    return "created";
  }
  if (result === "renamed" || result === "archived" || result === "restored" || result === "wiped" || result === "deactivated" || result === "reactivated"
    || result === "classbook_enabled" || result === "classbook_disabled" || result === "two_factor_enabled" || result === "two_factor_disabled") {
    revalidatePath("/organizations");
  }
  return result;
}
