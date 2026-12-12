import type {
  FeedbackCategory,
  FeedbackPriority,
  FeedbackStatus,
} from "../generated/prisma/enums.ts";
import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

/** LMS-142 (#145): meldingen en tickets. Vaste regels die database, API en schermen delen. */

export const feedbackCategories = ["BUG", "FEATURE", "CHANGE", "UX", "QUESTION", "LESSON_CONTENT"] as const satisfies readonly FeedbackCategory[];
export const feedbackStatuses = ["NEW", "IN_REVIEW", "PLANNED", "IN_PROGRESS", "DELIVERED", "REJECTED", "DUPLICATE"] as const satisfies readonly FeedbackStatus[];
export const feedbackPriorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const satisfies readonly FeedbackPriority[];

/** A ticket in one of these is closed: `closedAt` is set and the screenshot retention clock runs. */
export const closedFeedbackStatuses: readonly FeedbackStatus[] = ["DELIVERED", "REJECTED", "DUPLICATE"];

export const FEEDBACK_LIMITS = {
  titleMax: 120,
  descriptionMax: 5000,
  bugFieldMax: 3000,
  commentMax: 3000,
  pagePathMax: 500,
  userAgentMax: 400,
  attachmentMaxBytes: 5 * 1024 * 1024,
  attachmentsPerTicket: 5,
  bulkMax: 100,
} as const;

export const feedbackAttachmentTypes = ["image/png", "image/jpeg", "image/webp"] as const;

/** Screenshots are wiped this many months after a ticket is closed; the text stays (besluit Muhammet 12-12-2026). */
export const FEEDBACK_ATTACHMENT_RETENTION_MONTHS = 6;

export function isClosedFeedbackStatus(status: FeedbackStatus) {
  return closedFeedbackStatuses.includes(status);
}

export function feedbackAttachmentCutoff(now: Date, months = FEEDBACK_ATTACHMENT_RETENTION_MONTHS) {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return cutoff;
}

export function feedbackTicketCode(number: number) {
  return `KD-${String(number).padStart(4, "0")}`;
}

export function feedbackCategoryLabel(category: FeedbackCategory, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    BUG: t("Bug", "Hata"),
    FEATURE: t("Nieuwe feature", "Yeni özellik"),
    CHANGE: t("Wijziging bestaande feature", "Mevcut özellikte değişiklik"),
    UX: t("UX/verbetering", "Kullanım/iyileştirme"),
    QUESTION: t("Vraag", "Soru"),
    LESSON_CONTENT: t("Fout in lesinhoud", "Ders içeriğinde hata"),
  }[category];
}

export function feedbackStatusLabel(status: FeedbackStatus, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    NEW: t("Nieuw", "Yeni"),
    IN_REVIEW: t("In beoordeling", "İnceleniyor"),
    PLANNED: t("Gepland", "Planlandı"),
    IN_PROGRESS: t("In uitvoering", "Yapılıyor"),
    DELIVERED: t("Opgeleverd", "Tamamlandı"),
    REJECTED: t("Afgewezen", "Reddedildi"),
    DUPLICATE: t("Duplicaat", "Mükerrer"),
  }[status];
}

export function feedbackPriorityLabel(priority: FeedbackPriority, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    LOW: t("Laag", "Düşük"),
    MEDIUM: t("Normaal", "Normal"),
    HIGH: t("Hoog", "Yüksek"),
    URGENT: t("Dringend", "Acil"),
  }[priority];
}

export type FeedbackStatusTone = "positive" | "neutral" | "warning" | "negative" | "info";

export function feedbackStatusTone(status: FeedbackStatus): FeedbackStatusTone {
  return {
    NEW: "info",
    IN_REVIEW: "warning",
    PLANNED: "neutral",
    IN_PROGRESS: "info",
    DELIVERED: "positive",
    REJECTED: "negative",
    DUPLICATE: "neutral",
  }[status] as FeedbackStatusTone;
}
