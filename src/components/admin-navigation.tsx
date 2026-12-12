"use client";

import { usePathname } from "next/navigation";
import { AdminNavigationView } from "@/components/admin-portal-view";
import { useInterfaceLanguage } from "@/components/interface-language";

export function AdminNavigation({ showReports = true, showAuditLog = false, directoryOnly = false }: { showReports?: boolean; showAuditLog?: boolean; directoryOnly?: boolean } = {}) {
  const pathname = usePathname() ?? "";
  return <AdminNavigationView pathname={pathname} showReports={showReports} showAuditLog={showAuditLog} directoryOnly={directoryOnly} language={useInterfaceLanguage()} />;
}
