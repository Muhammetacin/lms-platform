"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { changeOrganization, type OrganizationChange } from "@/lib/organization-directory";
import { organizationMembershipStore } from "@/lib/organization-membership-store";
import { isOrganizationId, organizationSelectionCookie } from "@/lib/organization-selection";
import { parseOrganizationSettingsUpdate } from "@/lib/organization-settings-core";

async function setSelection(id: string) {
  (await cookies()).set(organizationSelectionCookie, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

function parseChange(operation: FormDataEntryValue | null, id: unknown, submittedName: unknown): OrganizationChange | null {
  const name = parseOrganizationSettingsUpdate({ name: submittedName })?.name;
  if (operation === "create" && name) return { kind: "create", name };
  if (!isOrganizationId(id)) return null;
  if (operation === "rename" && name) return { kind: "rename", id, name };
  if (operation === "archive" && typeof submittedName === "string" && submittedName.length <= 240) {
    return { kind: "archive", id, confirmation: submittedName };
  }
  if (operation === "restore") return { kind: "restore", id };
  return null;
}

export async function updateOrganization(form: FormData) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const operation = form.get("operation");
  const id = form.get("organizationId");
  if (operation === "select" && isOrganizationId(id)) {
    const role = await organizationMembershipStore.findOrganizationRole(user.id, id);
    if (!role) redirect("/organizations?status=forbidden");
    await setSelection(id);
    redirect(role === "MEMBER" ? "/learn" : "/admin");
  }

  const change = parseChange(operation, id, form.get("name"));
  if (!change) redirect("/organizations?status=invalid");
  const result = await changeOrganization(user.id, change).catch(() => {
    console.error("Organization management request could not be completed.");
    return "unavailable" as const;
  });
  if (typeof result === "object") {
    await setSelection(result.organizationId);
    redirect("/organizations?status=created");
  }
  if (result === "invalid_confirmation" && change.kind === "archive") {
    redirect(`/organizations?status=invalid_confirmation&organization=${change.id}`);
  }
  redirect(`/organizations?status=${result}`);
}
