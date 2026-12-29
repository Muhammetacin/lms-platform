import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { LearnerShell } from "@/components/learner-shell";
import { ClassbookHomeworkLink } from "@/components/classbook-ui";
import { CourseCover, courseCoverFor } from "@/components/course-cover";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import {
  KCourseCard, KIconTile, KLevelRing, KMedal, KPageHeader, KProgressRing, KStateCard, KStatTile, KWeekTile, type CourseCardState,
} from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { courseMeta } from "@/lib/course-card-meta";
import { getLearnerCourseStore, type LearnerCourseStore } from "@/lib/learner-course-server";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { getClassbookStore } from "@/lib/classbook-server";
import { addDays, brusselsToday, dateFromIso, HOMEWORK_WINDOW_DAYS, openHomework, weekRange, type LearnerClassbookWeek } from "@/lib/classbook-core";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import type { TenantContext } from "@/lib/tenant-context-core";
import type { InterfaceLanguage } from "@/lib/interface-language";
import { readCourseCoverOrder } from "@/lib/course-cover-order";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import type { InterfaceTheme } from "@/lib/interface-theme";
import { lessonHref } from "@/lib/learner-lesson-path";
import { levelProgress, levelRankName } from "@/lib/learner-xp-core";
import "./courses.css";
import "./home.css";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Mijn cursussen | Kademe", "Kurslarım | Kademe") };
}

type LearnerCourse = Awaited<ReturnType<LearnerCourseStore["list"]>>[number];
type Text = ReturnType<typeof interfaceText>;

function courseState(course: LearnerCourse): CourseCardState {
  if (!course.nextLesson && course.progress.total > 0) return "done";
  return course.progress.completed > 0 || course.nextLesson?.waitingForReview ? "busy" : "new";
}

function courseAction(course: LearnerCourse, t: Text) {
  const coursePath = `/learn/courses/${course.id}`;
  const { nextLesson, award } = course;
  if (nextLesson) {
    // v1.4.11 (#210): elke les heeft een eigen scherm.
    const href = lessonHref(course.id, nextLesson);
    if (nextLesson.waitingForReview) return { href, label: t("Bekijk inzending", "Gönderimi görüntüle"), primary: false };
    return { href, label: course.progress.completed ? t("Verder leren", "Öğrenmeye devam et") : t("Begin met leren", "Öğrenmeye başla"), primary: true };
  }
  if (award) {
    return { href: `/learn/profile#award-${award.id}`, label: award.kind === "BADGE" ? t("Bekijk je badge", "Rozetinizi görüntüleyin") : t("Bekijk je certificaat", "Sertifikanızı görüntüleyin"), primary: false };
  }
  return { href: coursePath, label: t("Bekijk cursus", "Kursu görüntüle"), primary: false };
}

/** De cursus voor "Ga verder": de eerste die bezig is en niet op de leraar wacht, anders de eerste nieuwe. */
function continueCourse(courses: LearnerCourse[]) {
  return courses.find((course) => course.nextLesson && !course.nextLesson.waitingForReview && course.progress.completed > 0)
    ?? courses.find((course) => course.nextLesson && !course.nextLesson.waitingForReview);
}

function ContinueCard({ course, language, coverOrder, theme }: { course: LearnerCourse; language: InterfaceLanguage; coverOrder?: number; theme: InterfaceTheme }) {
  const t = interfaceText(language);
  const number = new Intl.NumberFormat(interfaceLocale(language));
  const next = course.nextLesson!;
  const started = course.progress.completed > 0;
  const lessonNumber = number.format(next.number);
  return (
    <section className="home-continue" aria-labelledby="home-continue-title">
      <div className="home-continue-cover" aria-hidden="true"
        style={{ "--course-cover-background": courseCoverFor(course.id, { order: coverOrder, theme }).palette.background } as CSSProperties}>
        <CourseCover courseId={course.id} order={coverOrder} theme={theme} />
      </div>
      <div className="home-continue-body">
        <p className="k-eyebrow">{started ? t("Ga verder", "Devam et") : t("Begin hier", "Buradan başla")}</p>
        {/* The title is no link: the course card below and the action button already lead there (one link per destination). */}
        <h2 id="home-continue-title">{course.title}</h2>
        <p className="home-continue-lesson">
          {t(`Les ${lessonNumber} van ${number.format(course.progress.total)}`, `Ders ${lessonNumber} / ${number.format(course.progress.total)}`)}
          {" · "}<span>{next.title}</span>
        </p>
        <div className="home-continue-footer">
          <KProgressRing done={course.progress.completed} total={course.progress.total} size={56} language={language} />
          <Link className="primary-action ui-action-with-icon home-continue-action" href={lessonHref(course.id, next)} prefetch={false}>
            {started ? t(`Verder met les ${lessonNumber}`, `${lessonNumber}. derse devam et`) : t(`Begin met les ${lessonNumber}`, `${lessonNumber}. derse başla`)}
            <UiIcon name="arrow" />
          </Link>
        </div>
      </div>
    </section>
  );
}

type Home = NonNullable<Awaited<ReturnType<Awaited<ReturnType<typeof getLearnerAwardProfileStore>>["getHome"]>>>;

function StatTiles({ home, language }: { home: Home; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const number = new Intl.NumberFormat(interfaceLocale(language));
  const level = levelProgress(home.xp);
  const toNext = level.nextLevelXp === null ? null : level.nextLevelXp - level.xp;
  return (
    <section className="home-stats" aria-label={t("Jouw voortgang", "İlerlemen")}>
      <KStatTile
        visual={<KLevelRing level={level.level} progress={level.progress} language={language} />}
        value={t(`Level ${number.format(level.level)}`, `Seviye ${number.format(level.level)}`)}
        label={levelRankName(level.level, language)}
        hint={toNext === null ? t("Hoogste level", "En yüksek seviye") : t(`Nog ${number.format(toNext)} XP tot level ${number.format(level.level + 1)}`, `Seviye ${number.format(level.level + 1)} için ${number.format(toNext)} XP`)}
      />
      <KStatTile
        visual={<KIconTile icon="flame" tone={home.weekXp > 0 ? "accent" : "neutral"} />}
        value={`${number.format(home.weekXp)} XP`}
        label={t("Deze week", "Bu hafta")}
        neutral={home.weekXp === 0}
        hint={home.weekXp === 0 ? t("Rond een les af om XP te verdienen", "XP kazanmak için bir ders bitir") : undefined}
      />
      <KStatTile
        visual={home.activeWeeks > 0 ? <KWeekTile /> : <KIconTile icon="calendar" tone="neutral" />}
        value={home.activeWeeks === 1 ? t("1 week", "1 hafta") : t(`${number.format(home.activeWeeks)} weken`, `${number.format(home.activeWeeks)} hafta`)}
        label={t("Op rij aan het leren", "Üst üste öğrenme")}
        neutral={home.activeWeeks === 0}
        hint={home.activeWeeks === 0 ? t("Leer deze week om je reeks te starten", "Serini başlatmak için bu hafta öğren") : undefined}
      />
    </section>
  );
}

function ClassWeek({ week, language }: { week: LearnerClassbookWeek; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const dayFormat = new Intl.DateTimeFormat(interfaceLocale(language), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const sessions = [...week.sessions].sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const upcoming = sessions.find((session) => session.date >= week.today);
  const homework = openHomework(week);
  const day = (date: string) => {
    const text = dayFormat.format(dateFromIso(date));
    return text.charAt(0).toLocaleUpperCase(interfaceLocale(language)) + text.slice(1);
  };
  return (
    <section className="home-class-week" aria-labelledby="home-class-week-title">
      <div className="home-section-heading">
        <h2 id="home-class-week-title">{t("Deze week in de klas", "Bu hafta sınıfta")}</h2>
        <Link className="secondary-action ui-action-with-icon" href="/learn/klasboek" prefetch={false}>
          <UiIcon name="calendar" />{t("Open klasboek", "Sınıf defterini aç")}
        </Link>
      </div>
      {upcoming || homework.length ? (
        <ul className="home-class-week-list">
          {upcoming ? (
            <li>
              <KIconTile icon="calendar" size={40} />
              <div>
                <p className="home-class-week-label">{upcoming.date === week.today ? t("Vandaag", "Bugün") : t("Volgende les", "Sonraki ders")}</p>
                <p className="home-class-week-value">{upcoming.topic}</p>
                <p className="home-class-week-meta">
                  {day(upcoming.date)}{upcoming.startTime ? ` · ${upcoming.startTime}` : ""} · {upcoming.team.name}
                </p>
              </div>
            </li>
          ) : null}
          {homework.map((session) => (
            <li key={session.id}>
              <KIconTile icon="pencil" size={40} tone="accent" />
              <div>
                <p className="home-class-week-label">{t("Huiswerk", "Ödev")}</p>
                {session.homework ? <p className="home-class-week-value home-class-week-homework">{session.homework}</p> : null}
                <ClassbookHomeworkLink module={session.homeworkModule} language={language} />
                <p className="home-class-week-meta">
                  {t(`Van de les van ${day(session.date).toLocaleLowerCase(interfaceLocale(language))}`, `${day(session.date)} dersinden`)}
                  {week.teams.length > 1 ? ` · ${session.team.name}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-class-week-empty">{t("Er staan deze week geen lessen in het klasboek.", "Bu hafta sınıf defterinde ders yok.")}</p>
      )}
    </section>
  );
}

const medalGrade = { BRONZE: "bronze", SILVER: "silver", GOLD: "gold" } as const;

function CourseCard({ course, language, coverOrder, theme, awardTiers }: { course: LearnerCourse; language: InterfaceLanguage; coverOrder?: number; theme: InterfaceTheme; awardTiers: Home["awardTiers"] }) {
  const t = interfaceText(language);
  const state = courseState(course);
  const action = courseAction(course, t);
  return (
    <li>
      <KCourseCard
        cover={<CourseCover courseId={course.id} order={coverOrder} theme={theme} />}
        title={course.title}
        href={`/learn/courses/${course.id}`}
        meta={courseMeta(course, language)}
        state={state}
        progress={{ done: course.progress.completed, total: course.progress.total }}
        award={state === "done" && course.award ? <KMedal shape="circle" grade={medalGrade[awardTiers[course.award.id] ?? "GOLD"]} icon={course.award.kind === "BADGE" ? "badge" : "certificate"} size={40} /> : undefined}
        action={
          <Link className={action.primary ? "primary-action" : "secondary-action"} href={action.href} prefetch={false}
            aria-label={`${action.label} — ${course.title}`}>
            {action.label}
          </Link>
        }
        detail={course.nextLesson ? (course.nextLesson.waitingForReview
          ? <><UiIcon name="clock" /><span>{t("Wacht op beoordeling", "Değerlendirme bekleniyor")}</span></>
          : <><span className="k-course-card-detail-label">{t("Volgende les", "Sonraki ders")}</span> <span>{course.nextLesson.title}</span></>) : undefined}
        headingLevel={3}
        language={language}
      />
    </li>
  );
}

async function readClassWeek(tenant: TenantContext) {
  const { organizationId, userId } = tenant;
  const store = await getClassbookStore(tenant);
  if (!await store.isEnabled(organizationId)) return null;
  const today = brusselsToday(new Date());
  return store.learnerWeek(organizationId, userId, addDays(today, -HOMEWORK_WINDOW_DAYS), weekRange(today).end, today);
}

export default async function LearnerPage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  const { destination } = access;
  if (destination === "forbidden" || destination === "unavailable") {
    return <PortalAccessNotice reason={destination} />;
  }
  if (destination !== "/learn") redirect(destination);

  let courses: LearnerCourse[];
  let coverOrder: Map<string, number>;
  let home: Home | null;
  let classWeek: LearnerClassbookWeek | null;
  const { theme } = await readInterfaceAppearance();
  try {
    [courses, coverOrder, home, classWeek] = await Promise.all([
      (await getLearnerCourseStore()).list(access.tenant),
      readCourseCoverOrder(access.tenant.organizationId),
      (await getLearnerAwardProfileStore()).getHome(access.tenant),
      readClassWeek(access.tenant),
    ]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn" });
    return <PortalAccessNotice reason="unavailable" />;
  }

  const next = continueCourse(courses);
  const greeting = home?.firstName ? t(`Hoi ${home.firstName}`, `Merhaba ${home.firstName}`) : t("Hoi", "Merhaba");

  return (
    <LearnerShell home>
      <div className="learner-home">
        <KPageHeader
          eyebrow={t("Mijn cursussen", "Kurslarım")}
          title={greeting}
          description={next
            ? t("Fijn dat je er bent. Hier ga je verder waar je gebleven was.", "Hoş geldin. Kaldığın yerden buradan devam et.")
            : t("Fijn dat je er bent.", "Hoş geldin.")}
        />
        {next ? <ContinueCard course={next} language={language} coverOrder={coverOrder.get(next.id)} theme={theme} /> : null}
        {home ? <StatTiles home={home} language={language} /> : null}
        {classWeek ? <ClassWeek week={classWeek} language={language} /> : null}

        <section className="home-courses" aria-labelledby="home-courses-title">
          <div className="home-section-heading">
            <h2 id="home-courses-title">{t("Mijn cursussen", "Kurslarım")}</h2>
          </div>
          {courses.length ? (
            <ul className="k-course-grid" aria-labelledby="home-courses-title">
              {courses.map((course) => <CourseCard key={course.id} course={course} language={language} coverOrder={coverOrder.get(course.id)} theme={theme} awardTiers={home?.awardTiers ?? {}} />)}
            </ul>
          ) : (
            <KStateCard
              illustration="empty"
              title={t("Je hebt nog geen cursussen", "Henüz kursunuz yok")}
              text={t("Kies een cursus in de catalogus om te beginnen.", "Başlamak için katalogdan bir kurs seçin.")}
              action={<Link className="primary-action" href="/learn/catalog">{t("Naar de catalogus", "Kataloğa git")}</Link>}
            />
          )}
          {courses.length ? (
            <div className="home-catalog-link">
              <p>{t("Zin in meer? In de catalogus staan nog andere cursussen.", "Daha fazlası mı? Katalogda başka kurslar da var.")}</p>
              <Link className="secondary-action ui-action-with-icon" href="/learn/catalog" prefetch={false}>
                <UiIcon name="compass" />{t("Bekijk catalogus", "Kataloğu görüntüle")}
              </Link>
            </div>
          ) : null}
        </section>
      </div>
    </LearnerShell>
  );
}
