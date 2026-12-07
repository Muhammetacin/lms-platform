import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { interfaceText } from "@/lib/interface-language";
import { TeamDetailPage } from "@/components/team-management";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klasbeheer | LMS Platform", "Sınıf yönetimi | LMS Platform") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminTeamDetailPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  return <TeamDetailPage key={teamId} teamId={teamId} />;
}
