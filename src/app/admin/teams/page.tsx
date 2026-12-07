import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { TeamOverview } from "@/components/team-management";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klassen | LMS Platform", "Sınıflar | LMS Platform") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function AdminTeamsPage() {
  return <TeamOverview />;
}
