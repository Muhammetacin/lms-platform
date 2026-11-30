import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { EmployeeProfilePage } from "@/components/employee-management";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Medewerker | LMS Platform", "Çalışan | LMS Platform") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminEmployeeProfilePage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const { employeeId } = await params;
  return <EmployeeProfilePage employeeId={employeeId} />;
}
