import Link from "next/link";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { ClassbookBoard } from "@/components/classbook-board";
import { KPageHeader, KStateCard } from "@/components/kademe-ui";
import { brusselsToday, parseIsoDate, weekRange, type ClassbookTeam, type ClassbookTeamWeek } from "@/lib/classbook-core";
import { getClassbookStore, requireClassbookManager } from "@/lib/classbook-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "../../classbook-shared.css";
import "./classbook.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klasboek | Kademe", "Sınıf defteri | Kademe") };
}

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** LMS-164 (#194): het klasboek van de leraar: per klas en per week de lessen, lesnotities, huiswerk en aanwezigheid. */
export default async function ClassbookPage({ searchParams }: Props) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const params = await searchParams;
  const today = brusselsToday(new Date());
  const week = weekRange((typeof params.week === "string" && parseIsoDate(params.week)) || today);
  let enabled: boolean;
  let teams: ClassbookTeam[] = [];
  let data: ClassbookTeamWeek | null = null;
  let canDeleteRecorded = false;
  try {
    const tenant = await requireClassbookManager();
    const store = await getClassbookStore();
    enabled = await store.isEnabled(tenant.organizationId);
    if (enabled) {
      teams = await store.listTeams(tenant.organizationId);
      const chosen = teams.find((team) => team.id === params.klas) ?? teams[0];
      if (chosen) data = await store.teamWeek(tenant.organizationId, chosen.id, week.start, week.end);
    }
    canDeleteRecorded = tenant.role === "ADMIN" || tenant.role === "OWNER";
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }

  const header = (
    <KPageHeader title={t("Klasboek", "Sınıf defteri")} eyebrow={t("Lesgeven", "Ders verme")}
      description={t(
        "Houd per les bij wie er was, wat jullie deden en welk huiswerk er is. Leerlingen en hun ouders zien dit in het weekoverzicht van het leerlingaccount.",
        "Her ders için kimin geldiğini, ne yaptığınızı ve ödevi yazın. Öğrenciler ve velileri bunu öğrenci hesabındaki haftalık özette görür.",
      )} />
  );

  return (
    <div className="admin-page classbook-page">
      {!enabled ? (
        <>
          {header}
          <KStateCard illustration="off" title={t("Het klasboek staat niet aan", "Sınıf defteri açık değil")}
            text={t("Het klasboek is een aparte module. Neem contact op met Kademe om het voor je school aan te zetten.", "Sınıf defteri ayrı bir modüldür. Okulunuz için açtırmak üzere Kademe ile iletişime geçin.")} />
        </>
      ) : !data ? (
        <>
          {header}
          <KStateCard illustration="empty" title={t("Nog geen klassen", "Henüz sınıf yok")}
            text={t("Maak eerst een klas aan en deel er leerlingen in.", "Önce bir sınıf oluşturun ve öğrencileri ekleyin.")}
            action={<Link className="primary-action" href="/admin/teams">{t("Naar Klassen", "Sınıflara git")}</Link>} />
        </>
      ) : (
        <ClassbookBoard teams={teams} data={data} today={today} canDeleteRecorded={canDeleteRecorded} />
      )}
    </div>
  );
}
