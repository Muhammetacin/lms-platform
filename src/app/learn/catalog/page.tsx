import { PageHeader } from "@/components/page-header";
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

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Catalogus | Kademe", "Katalog | Kademe") };
}

export default async function CourseCatalogPage() {
  const t = interfaceText(await readInterfaceLanguage());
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
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }

  return (
    <LearnerShell catalog>
      <PageHeader title={t("Catalogus", "Katalog")} eyebrow={t("Cursusaanbod", "Kurs seçenekleri")} />
      {courses.length === 0 ? (
        <section className="learner-empty" aria-labelledby="empty-catalog">
          <h2 id="empty-catalog">{t("Er staan nog geen cursussen open voor inschrijving", "Şu anda kayda açık kurs yok")}</h2>
          <p>{t("Je vindt toegewezen cursussen onder ", "Atanmış kurslar için ")}<Link href="/learn">{t("Mijn cursussen", "Kurslarım")}</Link>{t(".", " sayfasına gidin.")}</p>
        </section>
      ) : (
        <ul className="learner-course-list" aria-label={t("Cursusaanbod", "Kurs seçenekleri")}>
          {courses.map((course) => (
            <li key={course.id}>
              <CourseCover courseId={course.id} order={coverOrder.get(course.id)} theme={theme} />
              <h2>{course.title}</h2>
              {course.description ? <p>{course.description}</p> : null}
              {course.accessible ? (
                <div className="learner-lesson-action">
                  <Link href={`/learn/courses/${course.id}`} prefetch={false}>{t("Open cursus", "Kursu aç")}</Link>
                </div>
              ) : <StartCatalogCourse courseId={course.id} />}
            </li>
          ))}
        </ul>
      )}
    </LearnerShell>
  );
}
