"use client";

import { usePathname } from "next/navigation";
import { AdminNavigationView } from "@/components/admin-portal-view";
import { useInterfaceLanguage } from "@/components/interface-language";

export function AdminNavigation({ showReports = true, showAuditLog = false, directoryOnly = false, showFeedbackTriage = false, showFeedback = true, showSchools = false, showClassbook = false, reviewCount }: { reviewCount?: number; showReports?: boolean; showAuditLog?: boolean; directoryOnly?: boolean; showFeedbackTriage?: boolean; showFeedback?: boolean; showSchools?: boolean; showClassbook?: boolean } = {}) {
  const pathname = usePathname() ?? "";
  return <AdminNavigationView pathname={pathname} showReports={showReports} showAuditLog={showAuditLog} directoryOnly={directoryOnly} showFeedbackTriage={showFeedbackTriage} showFeedback={showFeedback} showSchools={showSchools} showClassbook={showClassbook} reviewCount={reviewCount} language={useInterfaceLanguage()} />;
}
