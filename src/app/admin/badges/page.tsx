import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { ClassBadgeOverview, ClassBadgeReviewList } from "@/components/class-badge-management";
import { PageHeader } from "@/components/page-header";
import type { ClassBadge, ClassBadgeReviewItem } from "@/lib/class-badge-core";
import { getClassBadgeStore, requireClassBadgeManager } from "@/lib/class-badge-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "./class-badges.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Klasbadges | Kademe", "Sınıf rozetleri | Kademe") };
}

export const dynamic = "force-dynamic";

export default async function ClassBadgesPage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const now = new Date();
  let badges: ClassBadge[];
  let review: ClassBadgeReviewItem[];
  try {
    const tenant = await requireClassBadgeManager();
    const store = await getClassBadgeStore(tenant);
    [badges, review] = await Promise.all([store.list(tenant.organizationId), store.reviewQueue(tenant.organizationId, now)]);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }

  return (
    <div className="admin-page class-badge-page">
      <PageHeader title={t("Klasbadges", "Sınıf rozetleri")} eyebrow={t("Beloningen", "Ödüller")} />
      <p className="class-badge-intro">
        {t(
          "Maak badges voor prestaties in de klas, zoals een dua of surah uit het hoofd leren, en ken ze toe aan leerlingen. Een badge geeft de leerling XP en staat op het profiel van de leerling.",
          "Sınıftaki başarılar için rozetler oluşturun (örneğin bir dua veya sure ezberlemek) ve öğrencilere verin. Rozet öğrenciye XP kazandırır ve profilinde görünür.",
        )}
      </p>
      {badges.some(({ validityMonths }) => validityMonths !== null) || review.length ? (
        <ClassBadgeReviewList now={now.toISOString()} items={review.map((item) => ({
          ...item, approvedAt: item.approvedAt.toISOString(), expiresAt: item.expiresAt.toISOString(),
        }))} />
      ) : null}
      <ClassBadgeOverview badges={badges} />
    </div>
  );
}
