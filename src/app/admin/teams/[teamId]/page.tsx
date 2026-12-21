import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { TeamDetailPage } from "@/components/team-management";
import { can } from "@/lib/authorization";
import { getTenantContext } from "@/lib/tenant-context";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klasbeheer | Kademe", "Sınıf yönetimi | Kademe") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminTeamDetailPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  // v1.4.21: viering en scorebord van een klas kiest de school (directeur, schoolbeheerder, platformbeheerder).
  const tenant = await getTenantContext().catch(() => null);
  const canManageSchool = tenant ? await can(tenant.organizationId, "MANAGE_ORGANIZATION_SETTINGS").catch(() => false) : false;
  return <TeamDetailPage key={teamId} teamId={teamId} canManageSchool={canManageSchool} />;
}
