import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import {
  AdminDataUnavailableView,
  AdminShellView,
} from "@/components/admin-portal-view";
import { PortalAccessNotice } from "@/components/portal-access-notice";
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
  if (access.kind === "forbidden") return <PortalAccessNotice reason="forbidden" />;
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;

  return (
    <AdminShellView
      profile={access.profile}
      role={access.tenant.role}
      navigation={<AdminNavigation />}
      language={language}
      languageControl={<LanguagePicker />}
      logoutControl={<LogoutButton language="nl" />}
    >
      {children}
    </AdminShellView>
  );
}
