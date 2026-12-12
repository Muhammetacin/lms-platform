import type { ReactNode } from "react";
import { AdminNavigation } from "@/components/admin-navigation";
import { AdminShellView } from "@/components/admin-portal-view";
import { FeedbackReportButton } from "@/components/feedback-report";
import { LanguagePicker } from "@/components/interface-language";
import { AppearanceControls } from "@/components/interface-theme";
import { LogoutButton } from "@/components/logout-button";
import { MobileMenuButton } from "@/components/mobile-menu";
import type { AdminPortalProfile } from "@/lib/admin-portal-core";
import type { InterfaceLanguage } from "@/lib/interface-language";
import { readSupportEmail } from "@/lib/support-contact";
import type { OrganizationRole } from "@/generated/prisma/enums";

export function AdminWorkspace({ children, profile, role, language }: {
  children: ReactNode;
  profile: AdminPortalProfile;
  role?: OrganizationRole;
  language: InterfaceLanguage;
}) {
  return (
    <AdminShellView profile={profile} role={role} language={language} supportEmail={readSupportEmail(process.env.SUPPORT_EMAIL)}
      navigation={<AdminNavigation showReports={role !== "COACH"} showAuditLog={role === "OWNER"} directoryOnly={role === undefined} showFeedbackTriage={profile.platformAdmin === true} />}
      feedbackControl={role ? <FeedbackReportButton /> : undefined}
      appearanceControl={<AppearanceControls />} languageControl={<LanguagePicker />} logoutControl={<LogoutButton />}
      menuButton={<MobileMenuButton controls="admin-sidebar" />}>
      {children}
    </AdminShellView>
  );
}
