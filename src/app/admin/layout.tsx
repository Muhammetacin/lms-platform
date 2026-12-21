import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AdminWorkspace } from "@/components/admin-workspace";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";
import { readReviewCount } from "@/lib/teacher-work-server";
import "./admin-nav-count.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePrivacyConsent();
  const [access, language] = await Promise.all([getAdminPortalAccess(), readInterfaceLanguage()]);
  if (access.kind === "unauthenticated") redirect("/login");
  if (access.kind === "forbidden") return <AccessUnavailableView language={language} />;
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;

  // v1.4.13 (#215a): alle personeelsrollen kijken na (MANAGE_COURSES = leraar en hoger).
  const reviewCount = await readReviewCount(access.tenant.organizationId);
  return (
    <AdminWorkspace profile={access.profile} role={access.tenant.role} language={language} reviewCount={reviewCount}>
      {children}
    </AdminWorkspace>
  );
}
