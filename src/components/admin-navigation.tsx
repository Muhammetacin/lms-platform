"use client";

import { usePathname } from "next/navigation";
import { AdminNavigationView } from "@/components/admin-portal-view";
import { useInterfaceLanguage } from "@/components/interface-language";

export function AdminNavigation() {
  const pathname = usePathname() ?? "";
  return <AdminNavigationView pathname={pathname} language={useInterfaceLanguage()} />;
}
