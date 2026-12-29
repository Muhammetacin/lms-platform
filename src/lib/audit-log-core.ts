import type { AuditAction } from "../generated/prisma/enums.ts";
import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

/** Approved retention (2026-12-12, product owner): one school year. */
export const DEFAULT_AUDIT_RETENTION_DAYS = 365;
/** Lower bound so a typo in the environment cannot wipe recent evidence. */
export const MIN_AUDIT_RETENTION_DAYS = 30;
export const MAX_AUDIT_RETENTION_DAYS = 3650;
export const AUDIT_PAGE_SIZE = 50;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Reads AUDIT_RETENTION_DAYS; anything missing or out of bounds is rejected loudly, not guessed. */
export function readAuditRetentionDays(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_AUDIT_RETENTION_DAYS;
  const days = /^\d+$/.test(value.trim()) ? Number(value.trim()) : Number.NaN;
  if (!Number.isSafeInteger(days) || days < MIN_AUDIT_RETENTION_DAYS || days > MAX_AUDIT_RETENTION_DAYS) {
    throw new Error(`AUDIT_RETENTION_DAYS must be a whole number between ${MIN_AUDIT_RETENTION_DAYS} and ${MAX_AUDIT_RETENTION_DAYS}.`);
  }
  return days;
}

/** Events created strictly before this instant are past retention. */
export function auditRetentionCutoff(now: Date, retentionDays: number): Date {
  return new Date(now.getTime() - retentionDays * DAY_MS);
}

export const auditActions = [
  "EMPLOYEE_CREATED", "EMPLOYEE_UPDATED", "EMPLOYEE_DEACTIVATED", "EMPLOYEE_REACTIVATED", "EMPLOYEE_DELETED",
  "EMPLOYEE_DATA_EXPORTED", "PASSWORD_RESET_SENT", "PASSWORD_RESET_COMPLETED", "TWO_FACTOR_RESET", "TWO_FACTOR_REQUIRED_ENABLED", "TWO_FACTOR_REQUIRED_DISABLED", "EMPLOYEE_RETENTION_DELETED",
  "EMPLOYEE_ROLE_UPDATED", "EMPLOYEES_IMPORTED", "INVITATION_CREATED", "INVITATION_ACTIVATED",
  "TEAM_CREATED", "TEAM_UPDATED", "TEAM_DELETED", "TEAM_MEMBER_ADDED", "TEAM_MEMBER_REMOVED",
  "COURSE_MEMBER_GRANTED", "COURSE_MEMBER_REVOKED", "COURSE_TEAM_GRANTED", "COURSE_TEAM_REVOKED",
  "CLASS_BADGE_CREATED", "CLASS_BADGE_UPDATED", "CLASS_BADGE_DELETED", "CLASS_BADGE_AWARDED",
  "CLASS_BADGE_REVOKED", "CLASS_BADGE_RENEWED", "CLASS_BADGE_RENEWAL_DECLINED",
  "LESSON_DELETED_WITH_HISTORY", "MODULE_DELETED_WITH_HISTORY", "COURSE_DELETED_WITH_HISTORY",
  "ORGANIZATION_CREATED", "ORGANIZATION_RENAMED", "ORGANIZATION_ARCHIVED", "ORGANIZATION_RESTORED",
  "ORGANIZATION_DEACTIVATED", "ORGANIZATION_REACTIVATED", "ORGANIZATION_DATA_EXPORTED",
  "CLASSBOOK_ENABLED", "CLASSBOOK_DISABLED", "CLASS_SESSION_CREATED", "CLASS_SESSION_UPDATED",
  "CLASS_SESSION_DELETED", "CLASS_ATTENDANCE_RECORDED", "LEADERBOARD_ENABLED", "LEADERBOARD_DISABLED",
  "TEAM_ARCHIVED", "TEAM_RESTORED",
] as const satisfies readonly AuditAction[];

// Compile-time check that every enum value has a label in the list above.
type MissingAction = Exclude<AuditAction, (typeof auditActions)[number]>;
const _allActionsListed: MissingAction extends never ? true : never = true;
void _allActionsListed;

export function auditActionLabel(action: AuditAction, language: InterfaceLanguage): string {
  const t = interfaceText(language);
  const labels: Record<AuditAction, string> = {
    EMPLOYEE_CREATED: t("Leerling of personeelslid toegevoegd", "Öğrenci veya personel eklendi"),
    EMPLOYEE_UPDATED: t("Profiel gewijzigd", "Profil değiştirildi"),
    EMPLOYEE_DEACTIVATED: t("Account gedeactiveerd", "Hesap devre dışı bırakıldı"),
    EMPLOYEE_REACTIVATED: t("Account opnieuw geactiveerd", "Hesap yeniden etkinleştirildi"),
    EMPLOYEE_DELETED: t("Account verwijderd", "Hesap silindi"),
    EMPLOYEE_DATA_EXPORTED: t("Gegevens gedownload (inzageverzoek)", "Veriler indirildi (erişim talebi)"),
    PASSWORD_RESET_SENT: t("Herstellink voor wachtwoord verstuurd", "Parola sıfırlama bağlantısı gönderildi"),
    PASSWORD_RESET_COMPLETED: t("Wachtwoord hersteld", "Parola sıfırlandı"),
    TWO_FACTOR_RESET: t("Tweestapslogin teruggezet", "İki adımlı giriş sıfırlandı"),
    TWO_FACTOR_REQUIRED_ENABLED: t("Tweestapslogin verplicht gemaakt", "İki adımlı giriş zorunlu yapıldı"),
    TWO_FACTOR_REQUIRED_DISABLED: t("Tweestapslogin niet meer verplicht", "İki adımlı giriş artık zorunlu değil"),
    EMPLOYEE_RETENTION_DELETED: t("Automatisch verwijderd (12 maanden inactief)", "Otomatik silindi (12 ay etkin değil)"),
    EMPLOYEE_ROLE_UPDATED: t("Rol gewijzigd", "Rol değiştirildi"),
    EMPLOYEES_IMPORTED: t("Leerlingen geïmporteerd", "Öğrenciler içe aktarıldı"),
    INVITATION_CREATED: t("Uitnodiging aangemaakt", "Davet oluşturuldu"),
    INVITATION_ACTIVATED: t("Uitnodiging geactiveerd", "Davet etkinleştirildi"),
    TEAM_CREATED: t("Klas aangemaakt", "Sınıf oluşturuldu"),
    TEAM_UPDATED: t("Klas gewijzigd", "Sınıf değiştirildi"),
    TEAM_DELETED: t("Klas verwijderd", "Sınıf silindi"),
    TEAM_MEMBER_ADDED: t("Leerling aan klas toegevoegd", "Öğrenci sınıfa eklendi"),
    TEAM_MEMBER_REMOVED: t("Leerling uit klas gehaald", "Öğrenci sınıftan çıkarıldı"),
    COURSE_MEMBER_GRANTED: t("Cursus toegewezen aan leerling", "Kurs öğrenciye atandı"),
    COURSE_MEMBER_REVOKED: t("Cursus afgenomen van leerling", "Kurs öğrenciden geri alındı"),
    COURSE_TEAM_GRANTED: t("Cursus toegewezen aan klas", "Kurs sınıfa atandı"),
    COURSE_TEAM_REVOKED: t("Cursus afgenomen van klas", "Kurs sınıftan geri alındı"),
    CLASS_BADGE_CREATED: t("Klasbadge aangemaakt", "Sınıf rozeti oluşturuldu"),
    CLASS_BADGE_UPDATED: t("Klasbadge gewijzigd", "Sınıf rozeti değiştirildi"),
    CLASS_BADGE_DELETED: t("Klasbadge verwijderd", "Sınıf rozeti silindi"),
    CLASS_BADGE_AWARDED: t("Klasbadge toegekend", "Sınıf rozeti verildi"),
    CLASS_BADGE_REVOKED: t("Klasbadge ingetrokken", "Sınıf rozeti geri alındı"),
    CLASS_BADGE_RENEWED: t("Klasbadge opnieuw goedgekeurd", "Sınıf rozeti yeniden onaylandı"),
    CLASS_BADGE_RENEWAL_DECLINED: t("Klasbadge niet verlengd", "Sınıf rozeti uzatılmadı"),
    LESSON_DELETED_WITH_HISTORY: t("Les met werk van leerlingen verwijderd", "Öğrenci çalışmaları olan ders silindi"),
    MODULE_DELETED_WITH_HISTORY: t("Module met werk van leerlingen verwijderd", "Öğrenci çalışmaları olan modül silindi"),
    COURSE_DELETED_WITH_HISTORY: t("Cursus met werk van leerlingen verwijderd", "Öğrenci çalışmaları olan kurs silindi"),
    ORGANIZATION_CREATED: t("School aangemaakt", "Okul oluşturuldu"),
    ORGANIZATION_RENAMED: t("School hernoemd", "Okulun adı değiştirildi"),
    ORGANIZATION_ARCHIVED: t("School gearchiveerd", "Okul arşivlendi"),
    ORGANIZATION_RESTORED: t("School teruggezet", "Okul geri yüklendi"),
    ORGANIZATION_DEACTIVATED: t("School gedeactiveerd", "Okul devre dışı bırakıldı"),
    ORGANIZATION_REACTIVATED: t("School opnieuw geactiveerd", "Okul yeniden etkinleştirildi"),
    ORGANIZATION_DATA_EXPORTED: t("Alle gegevens van de school gedownload", "Okulun tüm verileri indirildi"),
    CLASSBOOK_ENABLED: t("Klasboek aangezet", "Sınıf defteri açıldı"),
    CLASSBOOK_DISABLED: t("Klasboek uitgezet", "Sınıf defteri kapatıldı"),
    LEADERBOARD_ENABLED: t("Scorebord aangezet", "Liderlik tablosu açıldı"),
    LEADERBOARD_DISABLED: t("Scorebord uitgezet", "Liderlik tablosu kapatıldı"),
    TEAM_ARCHIVED: t("Klas gearchiveerd", "Sınıf arşivlendi"),
    TEAM_RESTORED: t("Klas teruggezet", "Sınıf geri alındı"),
    CLASS_SESSION_CREATED: t("Les in klasboek gezet", "Sınıf defterine ders eklendi"),
    CLASS_SESSION_UPDATED: t("Les in klasboek gewijzigd", "Sınıf defterindeki ders değiştirildi"),
    CLASS_SESSION_DELETED: t("Les uit klasboek verwijderd", "Sınıf defterinden ders silindi"),
    CLASS_ATTENDANCE_RECORDED: t("Aanwezigheid opgeslagen", "Yoklama kaydedildi"),
  };
  return labels[action];
}

// v1.4.27 (#215d): elke actie hoort bij een soort met een eigen icoon in de lijst.
export type AuditCategory = "members" | "privacy" | "classes" | "courses" | "badges" | "classbook" | "school";

export function auditActionCategory(action: AuditAction): AuditCategory {
  if (action === "EMPLOYEE_DATA_EXPORTED" || action === "ORGANIZATION_DATA_EXPORTED" || action === "EMPLOYEE_RETENTION_DELETED") return "privacy";
  if (action.startsWith("EMPLOYEE") || action.startsWith("INVITATION") || action.startsWith("PASSWORD") || action === "TWO_FACTOR_RESET") return "members";
  if (action.startsWith("TEAM")) return "classes";
  if (action.startsWith("COURSE") || action.startsWith("LESSON") || action.startsWith("MODULE")) return "courses";
  if (action.startsWith("CLASS_BADGE")) return "badges";
  if (action.startsWith("CLASSBOOK") || action.startsWith("CLASS_SESSION") || action.startsWith("CLASS_ATTENDANCE")) return "classbook";
  return "school";
}

export const auditCategoryIcons = {
  members: "employees", privacy: "lock", classes: "teams", courses: "courses", badges: "badge", classbook: "calendar", school: "organizations",
} as const satisfies Record<AuditCategory, string>;

export function auditCategoryLabel(category: AuditCategory, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return {
    members: t("Leden", "Üyeler"), privacy: t("Privacy", "Gizlilik"), classes: t("Klassen", "Sınıflar"), courses: t("Cursussen", "Kurslar"),
    badges: t("Klasbadges", "Sınıf rozetleri"), classbook: t("Klasboek", "Sınıf defteri"), school: t("School", "Okul"),
  }[category];
}

export type AuditFilters = { action: AuditAction | ""; page: number };

export function readAuditFilters(params: Record<string, string | string[] | undefined>): AuditFilters {
  const action = typeof params.action === "string" && (auditActions as readonly string[]).includes(params.action)
    ? params.action as AuditAction : "";
  const page = typeof params.page === "string" && /^\d{1,6}$/.test(params.page) ? Number(params.page) : 1;
  return { action, page: page > 0 ? page : 1 };
}

export function auditHref(path: string, filters: AuditFilters, page = 1) {
  const query = new URLSearchParams();
  if (filters.action) query.set("action", filters.action);
  if (page > 1) query.set("page", String(page));
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

export type AuditLogRow = {
  id: string;
  createdAt: Date;
  action: AuditAction;
  actor: AuditParty;
  target: AuditParty;
  /** Second party, such as the leerling or klas of a course grant; null when the event has none. */
  related: AuditParty | null;
};

/** A resolved name, or a marker when the record no longer exists or the actor is the platform administrator. */
export type AuditParty =
  | { kind: "named"; name: string }
  | { kind: "badge"; titleNl: string; titleTr: string | null; learner: string | null }
  | { kind: "platformAdmin" }
  | { kind: "removed" };

export function auditPartyLabel(party: AuditParty, language: InterfaceLanguage) {
  const t = interfaceText(language);
  if (party.kind === "named") return party.name;
  if (party.kind === "badge") {
    const title = language === "tr" && party.titleTr ? party.titleTr : party.titleNl;
    return party.learner ? `${title} · ${party.learner}` : title;
  }
  if (party.kind === "platformAdmin") return t("Platformbeheerder", "Platform yöneticisi");
  return t("Niet meer aanwezig", "Artık mevcut değil");
}
