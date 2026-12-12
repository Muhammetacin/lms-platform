import type { FeedbackCategory, FeedbackStatus } from "@/generated/prisma/enums";
import { StatusBadge } from "@/components/status-badge";
import {
  feedbackCategoryLabel,
  feedbackStatusLabel,
  feedbackStatusTone,
  feedbackTicketCode,
  type FeedbackTicketSummary,
} from "@/lib/feedback-core";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";

export function FeedbackStatusBadge({ status, language }: { status: FeedbackStatus; language: InterfaceLanguage }) {
  return <StatusBadge tone={feedbackStatusTone(status)}>{feedbackStatusLabel(status, language)}</StatusBadge>;
}

export function FeedbackCategoryBadge({ category, language }: { category: FeedbackCategory; language: InterfaceLanguage }) {
  return <span className={`fb-badge fb-badge--${category.toLowerCase()}`}>{feedbackCategoryLabel(category, language)}</span>;
}

export function formatFeedbackDate(date: Date | string, language: InterfaceLanguage, withTime = false) {
  return new Intl.DateTimeFormat(interfaceLocale(language), {
    day: "numeric", month: "short", year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Europe/Brussels",
  }).format(new Date(date));
}

/** LMS-145: list of own (or, for the directeur, the school's) reports. */
export function FeedbackTicketTable({ tickets, language, showAuthor }: { tickets: FeedbackTicketSummary[]; language: InterfaceLanguage; showAuthor: boolean }) {
  const t = interfaceText(language);
  if (tickets.length === 0) {
    return <p className="fb-empty">{t("Nog geen meldingen. Gebruik de knop Melden bovenaan om een bug, idee of vraag door te geven.",
      "Henüz bildirim yok. Hata, fikir veya soru iletmek için üstteki Bildir düğmesini kullanın.")}</p>;
  }
  return (
    <div className="fb-tablewrap">
      <table className="fb-table">
        <thead>
          <tr>
            <th scope="col">{t("Melding", "Bildirim")}</th>
            <th scope="col">{t("Soort", "Tür")}</th>
            <th scope="col">{t("Status", "Durum")}</th>
            {showAuthor ? <th scope="col">{t("Gemeld door", "Bildiren")}</th> : null}
            <th scope="col">{t("Laatst bijgewerkt", "Son güncelleme")}</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id}>
              <td>
                <a href={`/admin/feedback/${ticket.id}`}>{ticket.title}</a>
                <small className="fb-code">{feedbackTicketCode(ticket.number)}</small>
              </td>
              <td><FeedbackCategoryBadge category={ticket.category} language={language} /></td>
              <td><FeedbackStatusBadge status={ticket.status} language={language} /></td>
              {showAuthor ? <td>{ticket.isOwn ? t("Jij", "Siz") : ticket.authorName ?? t("Onbekende gebruiker", "Bilinmeyen kullanıcı")}</td> : null}
              <td>{formatFeedbackDate(ticket.updatedAt, language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
