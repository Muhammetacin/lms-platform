import Link from "next/link";
import { AuthorizationError } from "@/lib/authorization-core";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { FeedbackAttachmentControls, FeedbackCommentForm } from "@/components/feedback-ticket-actions";
import { FeedbackCategoryBadge, FeedbackStatusBadge, formatFeedbackDate } from "@/components/feedback-views";
import { PageHeader } from "@/components/page-header";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import {
  feedbackCategoryLabel,
  feedbackStatusLabel,
  feedbackTicketCode,
  isClosedFeedbackStatus,
  isFeedbackId,
  type FeedbackTicketView,
  type FeedbackTimelineEntry,
} from "@/lib/feedback-core";
import { getFeedbackStore, requireFeedbackViewer } from "@/lib/feedback-server";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import type { FeedbackCategory, FeedbackStatus } from "@/generated/prisma/enums";
import "@/components/feedback.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ticketId: string }> };

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Melding | Kademe", "Bildirim | Kademe") };
}

function timelineText(entry: FeedbackTimelineEntry, language: InterfaceLanguage) {
  const t = interfaceText(language);
  if (entry.kind === "STATUS_CHANGE" && entry.toValue) {
    return t(`Status gewijzigd naar ${feedbackStatusLabel(entry.toValue as FeedbackStatus, language)}`,
      `Durum ${feedbackStatusLabel(entry.toValue as FeedbackStatus, language)} olarak değiştirildi`);
  }
  if (entry.kind === "CATEGORY_CHANGE" && entry.toValue) {
    return t(`Soort gewijzigd naar ${feedbackCategoryLabel(entry.toValue as FeedbackCategory, language)}`,
      `Tür ${feedbackCategoryLabel(entry.toValue as FeedbackCategory, language)} olarak değiştirildi`);
  }
  if (entry.kind === "DUPLICATE" && entry.toValue) {
    const code = feedbackTicketCode(Number(entry.toValue));
    return t(`Samengevoegd met ${code}: dezelfde melding bestond al`, `${code} ile birleştirildi: aynı bildirim zaten vardı`);
  }
  return null;
}

/** LMS-145: one report with screenshots and timeline; the submitter reacts and manages screenshots. */
export default async function FeedbackTicketPage({ params }: Props) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const { ticketId } = await params;
  if (!isFeedbackId(ticketId)) notFound();
  let ticket: FeedbackTicketView | null;
  try {
    const viewer = await requireFeedbackViewer();
    // v1.1.8: alleen de directeur en de platformbeheerder bekijken meldingen.
    if (!viewer.canViewSchool) throw new AuthorizationError("forbidden");
    ticket = await (await getFeedbackStore()).get(viewer, ticketId);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (!ticket) notFound();
  const closed = isClosedFeedbackStatus(ticket.status);
  const editable = ticket.isOwn && !closed;
  const nameOf = (entry: FeedbackTimelineEntry) => entry.authorIsPlatformAdmin
    ? t("Kademe (platformbeheerder)", "Kademe (platform yöneticisi)")
    : entry.authorName ?? t("Onbekende gebruiker", "Bilinmeyen kullanıcı");

  return (
    <div className="admin-page fb-page">
      <Link className="back-link" href="/admin/feedback">{t("Terug naar meldingen", "Bildirimlere dön")}</Link>
      <PageHeader title={ticket.title} eyebrow={feedbackTicketCode(ticket.number)} />
      <div className="fb-detail">
        <div className="fb-page">
          <section className="fb-panel" aria-labelledby="fb-description">
            <div className="fb-panelhead"><h2 id="fb-description">{t("Beschrijving", "Açıklama")}</h2></div>
            <div className="fb-section">
              <p>{ticket.description}</p>
              {ticket.category === "BUG" ? (
                <>
                  <h3>{t("Stappen om het na te doen", "Tekrar etmek için adımlar")}</h3><p>{ticket.stepsToReproduce}</p>
                  <h3>{t("Wat verwachtte je?", "Ne bekliyordunuz?")}</h3><p>{ticket.expected}</p>
                  <h3>{t("Wat gebeurde er?", "Ne oldu?")}</h3><p>{ticket.actual}</p>
                </>
              ) : null}
            </div>
          </section>

          <section className="fb-panel" aria-labelledby="fb-shots">
            <div className="fb-panelhead">
              <div>
                <h2 id="fb-shots">{t("Screenshots", "Ekran görüntüleri")}</h2>
                <p>{t("Alleen zichtbaar voor jou, de directeur en de platformbeheerder. Gewist 6 maanden na afsluiten.",
                  "Yalnızca size, müdüre ve platform yöneticisine görünür. Kapatıldıktan 6 ay sonra silinir.")}</p>
              </div>
              {editable ? <FeedbackAttachmentControls ticketId={ticket.id} count={ticket.attachments.length} /> : null}
            </div>
            <div className="fb-section">
              {ticket.attachments.length === 0 ? <p>{t("Geen screenshots.", "Ekran görüntüsü yok.")}</p> : (
                <ul className="fb-gallery">
                  {ticket.attachments.map((attachment) => {
                    const src = `/api/feedback/${ticket.id}/attachments/${attachment.id}`;
                    return (
                      <li key={attachment.id}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- private image served by an authenticated route */}
                        <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={attachment.name} loading="lazy" /></a>
                        <small>{attachment.name}</small>
                        {editable ? <FeedbackAttachmentControls ticketId={ticket.id} count={ticket.attachments.length} attachmentId={attachment.id} attachmentName={attachment.name} /> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="fb-panel" aria-labelledby="fb-timeline">
            <div className="fb-panelhead"><h2 id="fb-timeline">{t("Tijdlijn", "Zaman çizelgesi")}</h2></div>
            <ol className="fb-timeline">
              <li className="fb-event">
                <header><strong>{ticket.isOwn ? t("Jij", "Siz") : ticket.authorName ?? t("Onbekende gebruiker", "Bilinmeyen kullanıcı")}</strong><time>{formatFeedbackDate(ticket.createdAt, language, true)}</time></header>
                <p>{t("Melding gedaan", "Bildirim yapıldı")}</p>
              </li>
              {ticket.timeline.map((entry) => {
                const event = timelineText(entry, language);
                return (
                  <li key={entry.id} className={event ? "fb-event" : undefined}>
                    <header><strong>{nameOf(entry)}</strong><time>{formatFeedbackDate(entry.createdAt, language, true)}</time></header>
                    <p>{event ?? entry.body}</p>
                  </li>
                );
              })}
            </ol>
            {ticket.isOwn ? <FeedbackCommentForm ticketId={ticket.id} /> : <p className="fb-empty">{t("Alleen de indiener kan reageren.", "Yalnızca bildiren yanıt verebilir.")}</p>}
          </section>
        </div>

        <aside className="fb-panel" aria-labelledby="fb-facts">
          <div className="fb-panelhead"><h2 id="fb-facts">{t("Gegevens", "Bilgiler")}</h2></div>
          <dl className="fb-facts">
            <dt>{t("Status", "Durum")}</dt><dd><FeedbackStatusBadge status={ticket.status} language={language} /></dd>
            {ticket.duplicateOfNumber ? <><dt>{t("Duplicaat van", "Kopyası")}</dt><dd>{feedbackTicketCode(ticket.duplicateOfNumber)}</dd></> : null}
            <dt>{t("Soort", "Tür")}</dt><dd><FeedbackCategoryBadge category={ticket.category} language={language} /></dd>
            <dt>{t("Gemeld door", "Bildiren")}</dt><dd>{ticket.isOwn ? t("Jij", "Siz") : ticket.authorName ?? t("Onbekende gebruiker", "Bilinmeyen kullanıcı")}</dd>
            <dt>{t("Gemeld op", "Bildirim tarihi")}</dt><dd>{formatFeedbackDate(ticket.createdAt, language, true)}</dd>
            {ticket.courseTitle ? <><dt>{t("Cursus", "Kurs")}</dt><dd>{ticket.courseTitle}</dd></> : null}
            {ticket.lessonTitle ? <><dt>{t("Les", "Ders")}</dt><dd>{ticket.lessonTitle}</dd></> : null}
            {ticket.context.pagePath ? <><dt>{t("Pagina", "Sayfa")}</dt><dd>{ticket.context.pagePath}</dd></> : null}
            {ticket.context.viewport ? <><dt>{t("Scherm", "Ekran")}</dt><dd>{ticket.context.viewport}</dd></> : null}
            {ticket.context.appVersion ? <><dt>{t("Versie", "Sürüm")}</dt><dd>{ticket.context.appVersion}</dd></> : null}
            {ticket.context.userAgent ? <><dt>{t("Browser", "Tarayıcı")}</dt><dd>{ticket.context.userAgent}</dd></> : null}
            {ticket.closedAt ? <><dt>{t("Afgesloten op", "Kapanış tarihi")}</dt><dd>{formatFeedbackDate(ticket.closedAt, language, true)}</dd></> : null}
          </dl>
        </aside>
      </div>
    </div>
  );
}
