import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { EmployeeProfilePage } from "@/components/employee-management";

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
  return access.kind === "allowed" && <EmployeeProfilePage employeeId={employeeId} actorRole={access.tenant.role}
    platformAdmin={access.profile.platformAdmin === true} />;
}
