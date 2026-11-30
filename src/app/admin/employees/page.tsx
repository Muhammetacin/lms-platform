import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { EmployeeOverview } from "@/components/employee-management";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Medewerkers | LMS Platform", "Çalışanlar | LMS Platform") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminEmployeesPage() {
  const access = await getAdminPortalAccess();
  return access.kind === "allowed" && <EmployeeOverview actorRole={access.tenant.role} />;
}
