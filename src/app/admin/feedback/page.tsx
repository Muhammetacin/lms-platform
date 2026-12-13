import Link from "next/link";
import { AuthorizationError } from "@/lib/authorization-core";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { FeedbackReportButton } from "@/components/feedback-report";
import { FeedbackTicketTable } from "@/components/feedback-views";
import { PageHeader } from "@/components/page-header";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import type { FeedbackTicketSummary } from "@/lib/feedback-core";
import { getFeedbackStore, requireFeedbackViewer } from "@/lib/feedback-server";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "@/components/feedback.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Meldingen | Kademe", "Bildirimler | Kademe") };
}

export const dynamic = "force-dynamic";

/** LMS-145: own reports; the directeur also sees every report of the school (read only). */
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const requested = (await searchParams).scope === "school" ? "school" : "mine";
  let tickets: FeedbackTicketSummary[];
  let canViewSchool: boolean;
  try {
    const viewer = await requireFeedbackViewer();
    canViewSchool = viewer.canViewSchool;
    // v1.1.8: alleen de directeur en de platformbeheerder bekijken meldingen.
    if (!canViewSchool) throw new AuthorizationError("forbidden");
    tickets = await (await getFeedbackStore()).list(viewer, requested === "school" && canViewSchool ? "school" : "mine");
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  const scope = requested === "school" && canViewSchool ? "school" : "mine";

  return (
    <div className="admin-page fb-page">
      <PageHeader title={t("Meldingen", "Bildirimler")} eyebrow={t("Feedback", "Geri bildirim")}
        description={t("Bugs, ideeën, wijzigingen en vragen over Kademe. Hier volg je de status van je meldingen.",
          "Kademe hakkında hatalar, fikirler, değişiklikler ve sorular. Bildirimlerinizin durumunu buradan takip edersiniz.")} />
      <section className="fb-panel" aria-labelledby="feedback-list-title">
        <div className="fb-panelhead">
          <div>
            <h2 id="feedback-list-title">{scope === "school" ? t("Alle meldingen van de school", "Okulun tüm bildirimleri") : t("Mijn meldingen", "Bildirimlerim")}</h2>
            <p>{scope === "school"
              ? t("Je leest de meldingen van je collega's; reageren doet de indiener.", "Meslektaşlarınızın bildirimlerini okursunuz; yanıtı bildiren verir.")
              : t(`${tickets.length} melding(en)`, `${tickets.length} bildirim`)}</p>
          </div>
          <div className="fb-tabs">
            {canViewSchool ? (
              <>
                <Link href="/admin/feedback" aria-current={scope === "mine" ? "page" : undefined}>{t("Mijn meldingen", "Bildirimlerim")}</Link>
                <Link href="/admin/feedback?scope=school" aria-current={scope === "school" ? "page" : undefined}>{t("Hele school", "Tüm okul")}</Link>
              </>
            ) : null}
            <FeedbackReportButton canView />
          </div>
        </div>
        <FeedbackTicketTable tickets={tickets} language={language} showAuthor={scope === "school"} />
      </section>
    </div>
  );
}
