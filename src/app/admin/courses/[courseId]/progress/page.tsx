import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { interfaceText, interfaceNumber } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { KAvatar, KCrumbs, KDataList, KIconTile, KMedal, KPageHeader, KProgressBar, KStateCard, KStatTile, KStatusText, medalGradeName, progressText, type MedalGrade } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { progressStatus } from "@/lib/learning-progress";
import { getAssignedCourseProgress } from "@/lib/learning-progress-server";
import type { CourseAwardTier } from "@/lib/learner-trophy-core";
import "./progress.css";

export async function generateMetadata() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return { title: t("Voortgang | Kademe", "İlerleme | Kademe") };
}

export const dynamic = "force-dynamic";

const medalGrade: Record<CourseAwardTier, MedalGrade> = { BRONZE: "bronze", SILVER: "silver", GOLD: "gold" };

export default async function CourseProgressPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const { courseId } = await params;
  const { page: pageParameter } = await searchParams;
  const requestedPage = typeof pageParameter === "string" && /^\d+$/.test(pageParameter) ? Number(pageParameter) : 1;
  let result: Awaited<ReturnType<typeof getAssignedCourseProgress>>;
  try {
    result = await getAssignedCourseProgress(courseId, requestedPage > 0 ? requestedPage : 1);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!result) notFound();

  const { course, members, page, pageCount, totalMembers, totals } = result;
  const coursePath = `/admin/courses/${course.id}`;
  const pageUrl = `${coursePath}/progress`;
  const of = t(`van ${format(totalMembers)} ${totalMembers === 1 ? "leerling" : "leerlingen"}`, `${format(totalMembers)} öğrenciden`);
  return (
    <div className="admin-page k-admin-page course-progress-page">
      <KCrumbs label={t("Kruimelpad", "Konum")} items={[
        { label: t("Cursussen", "Kurslar"), href: "/admin/courses" },
        { label: course.title, href: coursePath },
        { label: t("Voortgang", "İlerleme") },
      ]} />
      <KPageHeader eyebrow={t("Cursus", "Kurs")} title={t("Voortgang", "İlerleme")}
        description={<>{course.title} · {t(`${format(totalMembers)} ${totalMembers === 1 ? "leerling" : "leerlingen"} toegewezen`, `${format(totalMembers)} öğrenci atandı`)}</>}
        actions={<Link className="secondary-action ui-action-with-icon" href={`${coursePath}/assignments`}><UiIcon name="userPlus" />{t("Toewijzen", "Ata")}</Link>} />
      {totalMembers === 0 ? (
        <KStateCard illustration="empty" title={t("Nog niemand heeft deze cursus", "Bu kursa henüz kimse atanmadı")}
          text={t("Er zijn geen actieve leerlingen met toegang tot deze cursus.", "Bu kursa erişimi olan etkin öğrenci yok.")}
          action={<Link className="primary-action" href={`${coursePath}/assignments`}>{t("Cursus toewijzen", "Kursu ata")}</Link>} />
      ) : (
        <>
          <section className="k-stat-row" aria-label={t("Samenvatting", "Özet")}>
            <KStatTile neutral={totals.completed === 0} visual={<KIconTile icon="checkCircle" tone={totals.completed ? "success" : "neutral"} size={40} />}
              value={format(totals.completed)} label={t("Afgerond", "Tamamlandı")} hint={of} />
            <KStatTile neutral={totals.inProgress === 0} visual={<KIconTile icon="trend" tone={totals.inProgress ? "primary" : "neutral"} size={40} />}
              value={format(totals.inProgress)} label={t("Bezig", "Devam ediyor")} hint={of} />
            <KStatTile neutral visual={<KIconTile icon="clock" tone="neutral" size={40} />}
              value={format(totals.notStarted)} label={t("Nog niet gestart", "Başlanmadı")} hint={of} />
          </section>
          <KDataList caption={t("Voortgang per leerling", "Öğrenciye göre ilerleme")} columns={[
            { key: "name", label: t("Leerling", "Öğrenci"), hideLabelOnPhone: true },
            { key: "progress", label: t("Voortgang", "İlerleme") },
            { key: "reward", label: t("Beloning", "Ödül") },
            { key: "status", label: t("Stand", "Durum") },
          ]} rows={members.map(({ id, name, email, progress, tier }) => {
            const status = progressStatus(progress, language);
            const done = progress.total > 0 && progress.completed >= progress.total;
            return {
              key: id,
              cells: {
                name: <span className="k-person-cell">
                  <KAvatar name={name} seed={id} />
                  <span className="k-person-cell-text">
                    <span className="k-person-cell-name">{name}</span>
                    {name !== email ? <span className="k-person-cell-meta">{email}</span> : null}
                  </span>
                </span>,
                progress: <KProgressBar done={progress.completed} total={progress.total} language={language}
                  label={t(`Afgeronde lessen van ${name}`, `${name} tamamlanan dersler`)}
                  text={t(`${progressText(progress.completed, progress.total, language)} lessen afgerond`, `${format(progress.total)} dersten ${format(progress.completed)} tanesi tamamlandı`)} />,
                reward: tier ? <span className="course-progress-reward">
                  <KMedal shape="circle" grade={medalGrade[tier]} icon="medal" size={24} />
                  {medalGradeName(medalGrade[tier], language)}
                </span> : <span className="k-muted"><span aria-hidden="true">—</span><span className="k-visually-hidden">{t("Geen beloning", "Ödül yok")}</span></span>,
                status: <KStatusText status={done ? "done" : progress.completed > 0 ? "now" : "todo"}>{status}</KStatusText>,
              },
            };
          })} />
          {pageCount > 1 ? (
            <nav className="course-progress-pages" aria-label={t("Pagina’s voortgang", "İlerleme sayfaları")}>
              {page > 1 ? <Link className="secondary-action" href={`${pageUrl}?page=${page - 1}`}>{t("Vorige", "Önceki")}</Link> : null}
              <span>{t(`Pagina ${format(page)} van ${format(pageCount)}`, `Sayfa ${format(page)} / ${format(pageCount)}`)}</span>
              {page < pageCount ? <Link className="secondary-action" href={`${pageUrl}?page=${page + 1}`}>{t("Volgende", "Sonraki")}</Link> : null}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
