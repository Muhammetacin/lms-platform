import type { ReactNode } from "react";
import { AdminNavigation } from "@/components/admin-navigation";
import { AdminShellView } from "@/components/admin-portal-view";
import { FeedbackReportButton } from "@/components/feedback-report";
import { MobileMenuButton } from "@/components/mobile-menu";
import { MobileMenuSettings, UserMenu } from "@/components/user-menu";
import type { AdminPortalProfile } from "@/lib/admin-portal-core";
import { interfaceText, organizationRoleLabel, type InterfaceLanguage } from "@/lib/interface-language";
import { readSupportEmail } from "@/lib/support-contact";
import type { OrganizationRole } from "@/generated/prisma/enums";

export function AdminWorkspace({ children, profile, role, language, reviewCount }: {
  children: ReactNode;
  /** v1.4.13 (#215a): teller bij Nakijken; undefined = geen menu-item. */
  reviewCount?: number;
  profile: AdminPortalProfile;
  role?: OrganizationRole;
  language: InterfaceLanguage;
}) {
  const name = profile.name?.trim() || profile.email;
  const detail = role && !profile.platformAdmin ? organizationRoleLabel(role, language) : interfaceText(language)("Platformbeheerder", "Platform yöneticisi");
  const securityHref = profile.platformAdmin ? "/platform/security" : role === "OWNER" || role === "ADMIN" ? "/security" : undefined;
  return (
    <AdminShellView profile={profile} role={role} language={language} supportEmail={readSupportEmail(process.env.SUPPORT_EMAIL)}
      navigation={<AdminNavigation showReports={role !== "COACH"} showAuditLog={role === "OWNER"} directoryOnly={role === undefined} showFeedbackTriage={profile.platformAdmin === true} showSchools={profile.platformAdmin === true} showClassbook={role !== undefined && profile.classbookEnabled === true} reviewCount={role ? reviewCount : undefined} />}
      feedbackControl={role ? <FeedbackReportButton variant="sidebar" /> : undefined}
      userMenu={<UserMenu name={name} detail={detail} securityHref={securityHref} />}
      menuSettings={<MobileMenuSettings name={name} detail={detail} securityHref={securityHref} />}
      menuButton={<MobileMenuButton controls="admin-sidebar" />}>
      {children}
    </AdminShellView>
  );
}
