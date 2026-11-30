import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDashboardView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { getAdminDashboardCounts, getAdminPortalAccess } from "@/lib/admin-portal-server";

export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Dashboard | LMS Platform", "Kontrol paneli | LMS Platform") };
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
  return <AdminDashboardView language={language} profile={access.profile} counts={counts} />;
}
