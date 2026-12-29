import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { EmployeeProfilePage, type EmployeeProfileSummary } from "@/components/employee-management";
import { readMemberSummary } from "@/lib/member-summary-prisma-store";
import { isEmployeeId } from "@/lib/employee-management-core";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Lid | Kademe", "Üye | Kademe") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminEmployeeProfilePage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const [{ employeeId }, access] = await Promise.all([params, getAdminPortalAccess()]);
  if (access.kind !== "allowed") return null;
  const platformAdmin = access.profile.platformAdmin === true;
  return <EmployeeProfilePage employeeId={employeeId} actorRole={access.tenant.role}
    platformAdmin={platformAdmin} twoFactorOn={platformAdmin && await hasTwoFactor(access.tenant.organizationId, employeeId)} summary={await summaryFor(access.tenant.organizationId, access.tenant.role, employeeId)} />;
}

/** v2.0.38: alleen de platformbeheerder kan de tweestapslogin van iemand terugzetten. */
async function hasTwoFactor(organizationId: string, employeeId: string) {
  if (!isEmployeeId(employeeId)) return false;
  const { db } = await import("@/lib/db");
  return await db.organizationMembership.count({
    where: { id: employeeId, organizationId, user: { platformAdmin: false, twoFactorCredential: { is: { enabledAt: { not: null } } } } },
  }).catch(() => 0) > 0;
}

/**
 * v1.4.21 (#215): klassen, lid sinds, level en cursusvoortgang. Een leraar ziet dit alleen bij een leerling
 * (zoals het profiel zelf); bij een fout of een onbekend id blijft de pagina gewoon werken zonder samenvatting.
 */
async function summaryFor(organizationId: string, role: string, employeeId: string): Promise<EmployeeProfileSummary | null> {
  if (!isEmployeeId(employeeId)) return null;
  try {
    const { db } = await import("@/lib/db");
    const summary = await readMemberSummary(db, organizationId, employeeId);
    if (!summary || (role === "COACH" && summary.learner === null)) return null;
    return { ...summary, memberSince: summary.memberSince.toISOString() };
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/admin/employees/[employeeId]" });
    return null;
  }
}
