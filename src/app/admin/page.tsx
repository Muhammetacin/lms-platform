import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDashboardView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { SchoolNameForm } from "@/components/school-name-form";
import { getAdminDashboardCounts, getAdminPortalAccess } from "@/lib/admin-portal-server";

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
  try {
    counts = await getAdminDashboardCounts(access.tenant.organizationId);
  } catch {
    return <AdminDataUnavailableView language={language} />;
  }
  // v1.2.13: alleen de directeur (en de platformbeheerder als directeur) wijzigt de schoolnaam.
  const schoolSettings = access.tenant.role === "OWNER"
    ? <SchoolNameForm organizationId={access.tenant.organizationId} name={access.profile.organizationName} />
    : undefined;
  return <AdminDashboardView language={language} profile={access.profile} counts={counts} schoolSettings={schoolSettings} />;
}
