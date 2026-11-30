import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDataUnavailableView,
  AdminShellView,
} from "@/components/admin-portal-view";
import { AdminNavigation } from "@/components/admin-navigation";
import { LanguagePicker } from "@/components/interface-language";
import { LogoutButton } from "@/components/logout-button";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { readInterfaceLanguage } from "@/lib/interface-language-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const [access, language] = await Promise.all([getAdminPortalAccess(), readInterfaceLanguage()]);
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "forbidden") return <AccessUnavailableView language={language} />;
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;

  return (
    <AdminShellView
      profile={access.profile}
      role={access.tenant.role}
      navigation={<AdminNavigation showReports={access.tenant.role !== "COACH"} />}
      language={language}
      languageControl={<LanguagePicker />}
      logoutControl={<LogoutButton language="nl" />}
    >
      {children}
    </AdminShellView>
  );
}
