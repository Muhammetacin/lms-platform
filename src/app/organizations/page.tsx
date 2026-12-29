import { redirect } from "next/navigation";
import { AdminWorkspace } from "@/components/admin-workspace";
import { AdminDataUnavailableView } from "@/components/admin-portal-view";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { isProductionDeployment } from "@/lib/deployment-environment";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { listOrganizations } from "@/lib/organization-directory";
import { canManageOrganizationSettings } from "@/lib/organization-directory-policy";
import { getTenantContext, TenantContextError } from "@/lib/tenant-context";
import { isTwoFactorRequiredForSchool } from "@/lib/two-factor-core";
import { OrganizationTable } from "./organization-table";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";

export default async function OrganizationsPage({ searchParams }: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  await requirePrivacyConsent();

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
  // v1.2.13: de scholenpagina is alleen voor de platformbeheerder.
  if (!directory.platformAdmin) redirect(access.kind === "allowed" && access.tenant.role !== "MEMBER" ? "/admin" : "/learn");
  const t = interfaceText(language);
  const production = isProductionDeployment(process.env);
  const organizations = directory.organizations.map(({ id, name, memberships, archivedAt, inactiveAt, classbookEnabled, twoFactorRequired, classCount, learnerCount, directorName }) => {
    const role = directory.platformAdmin && archivedAt === null ? "OWNER" as const : memberships[0]?.role;
    return {
      id,
      name,
      selected: id === tenant?.organizationId,
      archived: archivedAt !== null,
      inactive: inactiveAt !== null,
      classbookEnabled,
      twoFactorRequired: isTwoFactorRequiredForSchool(twoFactorRequired, production),
      classCount,
      learnerCount,
      directorName,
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
  return (
    <AdminWorkspace profile={{ name: user.name, email: user.email, organizationName: t("Alle scholen", "Tüm okullar"), platformAdmin: true }} language={language}>
      {content}
    </AdminWorkspace>
  );
}
