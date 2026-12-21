import Link from "next/link";
import { AuthorizationError } from "@/lib/authorization-core";
import { notFound, redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { FeedbackAttachmentControls, FeedbackCommentForm } from "@/components/feedback-ticket-actions";
import { formatFeedbackDate } from "@/components/feedback-views";
import { KAvatar, KCrumbs, KStatusText, type KStatus } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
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

// v1.4.29 (#216): status als icoon + woord, nooit alleen kleur.
const statusLook: Record<FeedbackStatus, KStatus> = {
  NEW: "info", IN_REVIEW: "warning", PLANNED: "waiting", IN_PROGRESS: "now", DELIVERED: "done", REJECTED: "error", DUPLICATE: "info",
};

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

  const authorName = ticket.isOwn ? t("Jij", "Siz") : ticket.authorName ?? t("Onbekende gebruiker", "Bilinmeyen kullanıcı");
  const code = feedbackTicketCode(ticket.number);

  return (
    <div className="admin-page k-admin-page fb-page fb-ticket-page">
      <KCrumbs label={t("Kruimelpad", "Konum")} items={[{ label: t("Meldingen", "Bildirimler"), href: "/admin/feedback" }, { label: code }]} />
      <header className="fb-ticket-head">
        <p className="k-eyebrow">{code} · {feedbackCategoryLabel(ticket.category, language)}</p>
        <h1>{ticket.title}</h1>
        <div className="fb-ticket-meta">
          <KStatusText status={statusLook[ticket.status]}>{feedbackStatusLabel(ticket.status, language)}</KStatusText>
          {ticket.duplicateOfNumber ? <span className="fb-chip"><UiIcon name="link" />{t(`Duplicaat van ${feedbackTicketCode(ticket.duplicateOfNumber)}`, `${feedbackTicketCode(ticket.duplicateOfNumber)} kopyası`)}</span> : null}
          {ticket.courseTitle ? <span className="fb-chip"><UiIcon name="book" />{ticket.courseTitle}</span> : null}
        </div>
      </header>
      <div className="fb-detail">
        <div className="fb-ticket-main">
          <section className="k-card fb-ticket-card" aria-labelledby="fb-description">
            <h2 id="fb-description">{t("Beschrijving", "Açıklama")}</h2>
            <p className="fb-text">{ticket.description}</p>
            {ticket.category === "BUG" ? (
              <>
                <h3>{t("Wat gebeurde er?", "Ne oldu?")}</h3><p className="fb-text">{ticket.actual}</p>
                <h3>{t("Wat verwachtte je?", "Ne bekliyordunuz?")}</h3><p className="fb-text">{ticket.expected}</p>
                <h3>{t("Stappen om het na te doen", "Tekrar etmek için adımlar")}</h3><p className="fb-text">{ticket.stepsToReproduce}</p>
              </>
            ) : null}
          </section>

          <section className="k-card fb-ticket-card" aria-labelledby="fb-shots">
            <div className="fb-ticket-cardhead">
              <h2 id="fb-shots">{t("Screenshots", "Ekran görüntüleri")}</h2>
              {editable ? <FeedbackAttachmentControls ticketId={ticket.id} count={ticket.attachments.length} /> : null}
            </div>
            {ticket.attachments.length === 0 ? <p className="k-muted">{t("Geen screenshots.", "Ekran görüntüsü yok.")}</p> : (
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
            <p className="fb-privacy"><UiIcon name="lock" />{t("Alleen zichtbaar voor de indiener, de directeur en de platformbeheerder. Gewist 6 maanden na afsluiten.",
              "Yalnızca bildirene, müdüre ve platform yöneticisine görünür. Kapatıldıktan 6 ay sonra silinir.")}</p>
          </section>

          <section className="k-card fb-ticket-card" aria-labelledby="fb-timeline">
            <h2 id="fb-timeline">{t("Tijdlijn", "Zaman çizelgesi")}</h2>
            <ol className="fb-ticket-timeline">
              {[...ticket.timeline].reverse().map((entry) => {
                const event = timelineText(entry, language);
                const name = nameOf(entry);
                return (
                  <li key={entry.id} data-kind={event ? "event" : "comment"}>
                    <KAvatar name={name} />
                    <div>
                      <p className="fb-ticket-line"><strong>{name}</strong> {event ? event.charAt(0).toLowerCase() + event.slice(1) : t("reageerde", "yanıtladı")}</p>
                      <time dateTime={new Date(entry.createdAt).toISOString()}>{formatFeedbackDate(entry.createdAt, language, true)}</time>
                      {event ? null : <p className="fb-bubble">{entry.body}</p>}
                    </div>
                  </li>
                );
              })}
              <li data-kind="event">
                <KAvatar name={authorName} />
                <div>
                  <p className="fb-ticket-line"><strong>{authorName}</strong> {t("deed de melding", "bildirimi yaptı")}</p>
                  <time dateTime={new Date(ticket.createdAt).toISOString()}>{formatFeedbackDate(ticket.createdAt, language, true)}</time>
                </div>
              </li>
            </ol>
            {ticket.isOwn ? <FeedbackCommentForm ticketId={ticket.id} /> : (
              <p className="k-note" data-tone="info"><UiIcon name="info" /><span>{t("Alleen de indiener kan reageren.", "Yalnızca bildiren yanıt verebilir.")}</span></p>
            )}
          </section>
        </div>

        <aside className="k-card fb-ticket-card" aria-labelledby="fb-facts">
          <h2 id="fb-facts">{t("Gegevens", "Bilgiler")}</h2>
          <dl className="fb-facts">
            <dt>{t("Gemeld door", "Bildiren")}</dt><dd>{authorName}</dd>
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
