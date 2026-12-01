import type { ReactNode } from "react";
import { AdminNavigation } from "@/components/admin-navigation";
import { AdminShellView } from "@/components/admin-portal-view";
import { LanguagePicker } from "@/components/interface-language";
import { LogoutButton } from "@/components/logout-button";
import type { AdminPortalProfile } from "@/lib/admin-portal-core";
import type { InterfaceLanguage } from "@/lib/interface-language";
import type { OrganizationRole } from "@/generated/prisma/enums";

export function AdminWorkspace({ children, profile, role, language }: {
  children: ReactNode;
  profile: AdminPortalProfile;
  role?: OrganizationRole;
  language: InterfaceLanguage;
}) {
  return (
    <AdminShellView profile={profile} role={role} language={language}
      navigation={<AdminNavigation showReports={role !== "COACH"} directoryOnly={role === undefined} />}
      languageControl={<LanguagePicker />} logoutControl={<LogoutButton />}>
      {children}
    </AdminShellView>
  );
}
