import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { SchoolLearningSettings } from "@/components/learning-settings";
import { TeamOverview } from "@/components/team-management";
import { can } from "@/lib/authorization";
import { readSchoolLearningSettings } from "@/lib/learning-settings-server";
import { getTenantContext } from "@/lib/tenant-context";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klassen | Kademe", "Sınıflar | Kademe") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Klassen maken, wijzigen, archiveren en verwijderen: schoolbeheerder en hoger; de server controleert dat ook. */
async function canManageTeams() {
  const tenant = await getTenantContext().catch(() => null);
  return tenant ? await can(tenant.organizationId, "MANAGE_TEAMS").catch(() => false) : false;
}

/** v1.4.10: directeur en schoolbeheerder kiezen hier ook het scorebord en de viering per klas. */
async function schoolSettings() {
  try {
    const tenant = await getTenantContext();
    if (!tenant || !await can(tenant.organizationId, "MANAGE_ORGANIZATION_SETTINGS")) return null;
    return await readSchoolLearningSettings(tenant.organizationId);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/admin/teams" });
    return null;
  }
}

export default async function AdminTeamsPage() {
  const [settings, canManage] = await Promise.all([schoolSettings(), canManageTeams()]);
  return <TeamOverview canManage={canManage} settings={settings ? <SchoolLearningSettings {...settings} /> : undefined} />;
}
