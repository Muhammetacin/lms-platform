import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { ClassBadgeDetail } from "@/components/class-badge-management";
import { PageHeader } from "@/components/page-header";
import { classBadgeTitle, type ClassBadgeDetail as Detail } from "@/lib/class-badge-core";
import { getClassBadgeStore, requireClassBadgeManager } from "@/lib/class-badge-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { isCourseId } from "@/lib/course-core";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "../class-badges.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klasbadge | Kademe", "Sınıf rozeti | Kademe") };
}

export const dynamic = "force-dynamic";

export default async function ClassBadgeDetailPage({ params }: { params: Promise<{ badgeId: string }> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { badgeId } = await params;
  let detail: Detail | null;
  try {
    const tenant = await requireClassBadgeManager();
    detail = isCourseId(badgeId) ? await (await getClassBadgeStore()).detail(tenant.organizationId, badgeId) : null;
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!detail) notFound();

  return (
    <div className="admin-page class-badge-page">
      <Link className="back-link" href="/admin/badges">{t("← Klasbadges", "← Sınıf rozetleri")}</Link>
      <PageHeader title={classBadgeTitle(detail.badge, language)} eyebrow={t("Klasbadge", "Sınıf rozeti")} />
      <ClassBadgeDetail
        badge={detail.badge}
        holders={detail.holders.map((holder) => ({
          ...holder,
          awardedAt: holder.awardedAt.toISOString(),
          approvedAt: holder.approvedAt.toISOString(),
          expiresAt: holder.expiresAt?.toISOString() ?? null,
        }))}
        now={new Date().toISOString()}
        learners={detail.learners}
        teams={detail.teams}
      />
    </div>
  );
}
