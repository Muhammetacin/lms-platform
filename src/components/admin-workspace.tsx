import type { ReactNode } from "react";
import { AdminNavigation } from "@/components/admin-navigation";
import { AdminShellView } from "@/components/admin-portal-view";
import { LanguagePicker } from "@/components/interface-language";
import { AppearanceControls } from "@/components/interface-theme";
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
      navigation={<AdminNavigation showReports={role !== "COACH"} showAuditLog={role === "OWNER"} directoryOnly={role === undefined} />}
      appearanceControl={<AppearanceControls />} languageControl={<LanguagePicker />} logoutControl={<LogoutButton />}>
      {children}
    </AdminShellView>
  );
}
