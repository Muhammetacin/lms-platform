import { KCourseCard, KPageHeader, KStateCard } from "@/components/kademe-ui";
import { courseMeta } from "@/lib/course-card-meta";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { CourseCover } from "@/components/course-cover";
import { readCourseCoverOrder } from "@/lib/course-cover-order";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { StartCatalogCourse } from "@/components/start-catalog-course";
import { listCourseCatalog } from "@/lib/course-catalog-prisma-store";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import "../courses.css";
import "../home.css";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Catalogus | Kademe", "Katalog | Kademe") };
}

export default async function CourseCatalogPage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  const { destination } = access;
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  if (destination !== "/learn") redirect(destination);

  let courses: Awaited<ReturnType<typeof listCourseCatalog>>;
  let coverOrder: Map<string, number>;
  const { theme } = await readInterfaceAppearance();
  try {
    const { db } = await import("@/lib/db");
    [courses, coverOrder] = await Promise.all([listCourseCatalog(db, access.tenant), readCourseCoverOrder(access.tenant.organizationId)]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/catalog" });
    return <PortalAccessNotice reason="unavailable" />;
  }

  return (
    <LearnerShell catalog>
      <div className="learner-home">
        <KPageHeader
          eyebrow={t("Cursusaanbod", "Kurs seçenekleri")}
          title={t("Catalogus", "Katalog")}
          description={t("Kies een cursus en begin wanneer je wilt. Je vindt hem daarna onder Mijn cursussen.", "Bir kurs seç ve istediğin zaman başla. Sonra Kurslarım altında bulursun.")}
        />
        {courses.length === 0 ? (
          <KStateCard
            illustration="empty"
            title={t("Er staan nog geen cursussen open voor inschrijving", "Şu anda kayda açık kurs yok")}
            text={t("Je leraar zet hier cursussen klaar. Cursussen die je leraar je gaf, staan al onder Mijn cursussen.", "Öğretmenin kursları burada hazırlar. Öğretmeninin verdiği kurslar zaten Kurslarım altında.")}
            action={<Link className="primary-action" href="/learn">{t("Naar Mijn cursussen", "Kurslarıma git")}</Link>}
          />
        ) : (
          <ul className="k-course-grid" aria-label={t("Cursusaanbod", "Kurs seçenekleri")}>
            {courses.map((course) => (
              <li key={course.id}>
                <KCourseCard
                  cover={<CourseCover courseId={course.id} order={coverOrder.get(course.id)} theme={theme} />}
                  title={course.title}
                  href={`/learn/courses/${course.id}`}
                  meta={courseMeta(course, language)}
                  state={course.accessible ? "enrolled" : "new"}
                  detail={course.description ? <span className="catalog-course-description">{course.description}</span> : undefined}
                  action={course.accessible
                    ? <Link className="secondary-action" href={`/learn/courses/${course.id}`} prefetch={false} aria-label={`${t("Open cursus", "Kursu aç")} — ${course.title}`}>{t("Open cursus", "Kursu aç")}</Link>
                    : <StartCatalogCourse courseId={course.id} />}
                  headingLevel={2}
                  language={language}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </LearnerShell>
  );
}
