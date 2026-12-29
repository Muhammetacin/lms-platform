import type { TransactionalEmail } from "./email-delivery-core.ts";
import { feedbackCategoryLabel, feedbackTicketCode, type FeedbackTicketSummary } from "./feedback-core.ts";
import { escapeHtml } from "./password-reset-email.ts";

/** De mail aan Kademe over een nieuwe melding. Titel, tekst, naam en screenshots blijven in de app: ze kunnen persoonsgegevens bevatten. */
export function createFeedbackEmail(ticket: Pick<FeedbackTicketSummary, "number" | "category">, school: string, appUrl: string, recipient: string): TransactionalEmail {
  const code = feedbackTicketCode(ticket.number);
  const category = feedbackCategoryLabel(ticket.category, "nl");
  const url = new URL(`/feedback?q=${code}`, appUrl).href;
  return {
    to: recipient,
    subject: `Nieuwe melding ${code}: ${category}`,
    text: [`Nieuwe melding ${code} in Kademe.`, "", `Soort: ${category}`, `School: ${school}`, "", "Open de melding in de wachtrij:", url].join("\n"),
    html: `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Nieuwe melding</title></head><body style="font-family:Arial,Helvetica,sans-serif;color:#17231e;font-size:16px;line-height:1.6;"><h1 style="font-size:22px;">Nieuwe melding ${code}</h1><p>Soort: ${category}<br>School: ${escapeHtml(school)}</p><p><a href="${escapeHtml(url)}" style="color:#205b3d;">Open de melding in de wachtrij</a></p></body></html>`,
  };
}
