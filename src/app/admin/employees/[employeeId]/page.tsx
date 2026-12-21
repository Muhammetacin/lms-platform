import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { EmployeeProfilePage, type EmployeeProfileSummary } from "@/components/employee-management";
import { readMemberSummary } from "@/lib/member-summary-prisma-store";
import { isEmployeeId } from "@/lib/employee-management-core";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Leerling | Kademe", "Öğrenci | Kademe") };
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
  return <EmployeeProfilePage employeeId={employeeId} actorRole={access.tenant.role}
    platformAdmin={access.profile.platformAdmin === true} summary={await summaryFor(access.tenant.organizationId, access.tenant.role, employeeId)} />;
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
  } catch {
    return null;
  }
}
