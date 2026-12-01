import { redirect } from "next/navigation";
import { LanguagePicker } from "@/components/interface-language";
import { LogoutButton } from "@/components/logout-button";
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

  const [language, directory, tenant, { status }] = await Promise.all([
    readInterfaceLanguage(),
    listOrganizations(user.id),
    getTenantContext().catch((error: unknown) => {
      if (error instanceof TenantContextError && error.status === 403) return null;
      throw error;
    }),
    searchParams,
  ]);
  const t = interfaceText(language);
  const organizations = directory.organizations.map(({ id, name, memberships, archivedAt }) => {
    const role = memberships[0]?.role;
    return {
      id,
      name,
      selected: id === tenant?.organizationId,
      archived: archivedAt !== null,
      role,
      canRename: canManageOrganizationSettings(directory.platformAdmin, role),
    };
  });

  return (
    <div className="learner-shell">
      <header className="learner-header">
        <div className="learner-header-inner">
          {tenant && <a className="learner-text-link" href={tenant.role === "MEMBER" ? "/learn" : "/admin"}>
            {t("Naar mijn omgeving", "Alanıma git")}
          </a>}
          <div className="learner-header-actions">
            <LanguagePicker />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="learner-main organization-directory">
        <OrganizationTable organizations={organizations} platformAdmin={directory.platformAdmin}
          selectionForbidden={status === "forbidden"} />
      </main>
    </div>
  );
}
