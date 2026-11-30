import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { EmployeeOverview } from "@/components/employee-management";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Medewerkers | LMS Platform", "Çalışanlar | LMS Platform") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function AdminEmployeesPage() {
  return <EmployeeOverview />;
}
