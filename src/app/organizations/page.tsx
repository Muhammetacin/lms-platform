import { redirect } from "next/navigation";
import { AdminWorkspace } from "@/components/admin-workspace";
import { AdminDataUnavailableView } from "@/components/admin-portal-view";
import { LearnerShell } from "@/components/learner-shell";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { listOrganizations } from "@/lib/organization-directory";
import { canManageOrganizationSettings } from "@/lib/organization-directory-policy";
import { getTenantContext, TenantContextError } from "@/lib/tenant-context";
import { OrganizationTable } from "./organization-table";

export default async function OrganizationsPage({ searchParams }: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const [language, directory, tenant, access, { status }] = await Promise.all([
    readInterfaceLanguage(),
    listOrganizations(user.id),
    getTenantContext().catch((error: unknown) => {
      if (error instanceof TenantContextError && error.status === 403) return null;
      throw error;
    }),
    getAdminPortalAccess(),
    searchParams,
  ]);
  const t = interfaceText(language);
  const organizations = directory.organizations.map(({ id, name, memberships, archivedAt, inactiveAt }) => {
    const role = memberships[0]?.role;
    return {
      id,
      name,
      selected: id === tenant?.organizationId,
      archived: archivedAt !== null,
      inactive: inactiveAt !== null,
      role,
      canRename: canManageOrganizationSettings(directory.platformAdmin, role),
    };
  });

  const content = (
    <div className="admin-page organization-directory">
      <OrganizationTable organizations={organizations} platformAdmin={directory.platformAdmin}
        selectionForbidden={status === "forbidden"} />
    </div>
  );
  if (access.kind === "allowed") {
    return <AdminWorkspace profile={access.profile} role={access.tenant.role} language={language}>{content}</AdminWorkspace>;
  }
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;
  if (directory.platformAdmin) {
    return (
      <AdminWorkspace profile={{ name: user.name, email: user.email, organizationName: t("Alle organisaties", "Tüm kuruluşlar") }} language={language}>
        {content}
      </AdminWorkspace>
    );
  }
  return <LearnerShell organizations>{content}</LearnerShell>;
}
