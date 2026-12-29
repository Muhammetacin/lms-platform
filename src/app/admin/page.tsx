import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDashboardView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { SchoolExport } from "@/components/school-export";
import { SchoolNameForm } from "@/components/school-name-form";
import { getAdminDashboardCounts, getAdminPortalAccess } from "@/lib/admin-portal-server";
import { TeacherToDoTiles, TeacherToday } from "@/components/teacher-today";
import { getTeacherWorkStore } from "@/lib/teacher-work-server";
import { brusselsToday } from "@/lib/classbook-core";
import "./dashboard.css";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Dashboard | Kademe", "Kontrol paneli | Kademe") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminDashboardPage() {
  const [access, language] = await Promise.all([getAdminPortalAccess(), readInterfaceLanguage()]);
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "forbidden") return <AccessUnavailableView language={language} />;
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;

  let counts: Awaited<ReturnType<typeof getAdminDashboardCounts>>;
  let work: { toDo: Awaited<ReturnType<Awaited<ReturnType<typeof getTeacherWorkStore>>["toDo"]>>; today: Awaited<ReturnType<Awaited<ReturnType<typeof getTeacherWorkStore>>["today"]>> };
  const now = new Date();
  const today = brusselsToday(now);
  try {
    const store = await getTeacherWorkStore(access.tenant);
    const { organizationId } = access.tenant;
    const [courseCounts, toDo, sessions] = await Promise.all([
      getAdminDashboardCounts(organizationId), store.toDo(organizationId, now), store.today(organizationId, today),
    ]);
    counts = courseCounts;
    work = { toDo, today: sessions };
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/admin" });
    return <AdminDataUnavailableView language={language} />;
  }
  // v1.2.13: alleen de directeur (en de platformbeheerder als directeur) wijzigt de schoolnaam.
  const schoolSettings = access.tenant.role === "OWNER"
    ? <>
        <SchoolNameForm organizationId={access.tenant.organizationId} name={access.profile.organizationName} />
        <SchoolExport language={language} />
      </>
    : undefined;
  return (
    <AdminDashboardView language={language} profile={access.profile} counts={counts} schoolSettings={schoolSettings}
      work={<>
        <TeacherToday sessions={work.today} today={today} language={language} />
        <TeacherToDoTiles toDo={work.toDo} language={language} />
      </>} />
  );
}
