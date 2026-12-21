import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

export type TeamListItem = {
  id: string;
  name: string;
  description: string | null;
  /** v1.4.21: overzicht voor de pagina Klassen (ontbreekt bij oudere antwoorden). */
  playfulness?: "CALM" | "FESTIVE";
  leaderboardEnabled?: boolean;
  archived?: boolean;
  learnerCount?: number;
  teacherNames?: string[];
};

/** Leest een klas uit een API-antwoord; onbekende of ongeldige velden vallen weg. */
export function teamListItemFrom(value: unknown): TeamListItem | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const team = value as Record<string, unknown>;
  if (typeof team.id !== "string" || typeof team.name !== "string") return null;
  return {
    id: team.id,
    name: team.name,
    description: typeof team.description === "string" ? team.description : null,
    ...(team.playfulness === "CALM" || team.playfulness === "FESTIVE" ? { playfulness: team.playfulness } : {}),
    ...(typeof team.leaderboardEnabled === "boolean" ? { leaderboardEnabled: team.leaderboardEnabled } : {}),
    ...(team.archivedAt === null || typeof team.archivedAt === "string" ? { archived: team.archivedAt !== null } : {}),
    ...(typeof team.learnerCount === "number" && Number.isInteger(team.learnerCount) && team.learnerCount >= 0 ? { learnerCount: team.learnerCount } : {}),
    ...(Array.isArray(team.teacherNames) && team.teacherNames.every((name) => typeof name === "string") ? { teacherNames: team.teacherNames as string[] } : {}),
  };
}

export type TeamMemberItem = {
  id: string;
  role?: "OWNER" | "ADMIN" | "COACH" | "MEMBER";
  email: string;
  employeeName: string | null;
  jobTitle?: string | null;
  department?: string | null;
};

export type TeamEmployeeOption = {
  id: string;
  email: string;
  name: string | null;
  active: boolean;
};

export type TeamDraftErrors = { name?: string; description?: string };

const controlCharacterPattern = /[\u0000-\u001f\u007f-\u009f\p{Cs}]/u;

export function validateTeamDraft(nameValue: string, descriptionValue: string, language: InterfaceLanguage = "nl"): TeamDraftErrors {
  const t = interfaceText(language);
  const errors: TeamDraftErrors = {};
  const name = nameValue.trim();
  const description = descriptionValue.trim();
  const nameLength = [...name].length;
  if (nameLength < 2 || nameLength > 120 || controlCharacterPattern.test(name)) {
    errors.name = t("Voer een klasnaam van 2 tot 120 tekens in, zonder controletekens.", "Kontrol karakteri içermeyen 2–120 karakterlik bir sınıf adı girin.");
  }
  if ([...description].length > 500 || controlCharacterPattern.test(description)) {
    errors.description = t("Gebruik maximaal 500 tekens, zonder controletekens.", "Kontrol karakteri olmadan en fazla 500 karakter kullanın.");
  }
  return errors;
}

export function filterTeams(teams: TeamListItem[], query: string): TeamListItem[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return teams;
  return teams.filter((team) =>
    team.name.toLocaleLowerCase().includes(normalized)
    || (team.description ?? "").toLocaleLowerCase().includes(normalized),
  );
}

export function filterAddableEmployees(
  employees: TeamEmployeeOption[],
  members: TeamMemberItem[],
  query: string,
): TeamEmployeeOption[] {
  const normalized = query.trim().toLocaleLowerCase();
  const existingIds = new Set(members.map((member) => member.id));
  return employees.filter((employee) => {
    if (!employee.active || existingIds.has(employee.id)) return false;
    if (!normalized) return true;
    return (employee.name ?? "").toLocaleLowerCase().includes(normalized)
      || employee.email.toLocaleLowerCase().includes(normalized);
  });
}

export function teamApiErrorMessage(status: number, body: unknown, language: InterfaceLanguage = "nl"): string {
  const t = interfaceText(language);
  const code = typeof body === "object" && body !== null && !Array.isArray(body)
    && "error" in body && typeof body.error === "string"
    ? body.error
    : "";
  if (status === 0) return t("De server is onbereikbaar. Controleer je verbinding en probeer opnieuw.", "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.");
  if (status === 401) return t("Je sessie is verlopen. Meld je opnieuw aan.", "Oturumunuz sona erdi. Devam etmek için yeniden oturum açın.");
  if (status === 403) return t("Je hebt geen toestemming meer om klassen te beheren.", "Artık sınıfları yönetme izniniz yok.");
  if (code === "recorded_attendance") return t("In het klasboek van deze klas staat al aanwezigheid. Alleen een schoolbeheerder of de directeur kan deze klas verwijderen; de lessen en aanwezigheid verdwijnen dan mee.", "Bu sınıfın sınıf defterinde yoklama kayıtları var. Bu sınıfı yalnızca okul yöneticisi veya müdür silebilir; dersler ve yoklamalar da silinir.");
  if (code === "team_name_conflict") return t("Er bestaat al een klas met deze naam in je school.", "Okulunuzda aynı ada sahip bir sınıf zaten var.");
  if (code === "team_membership_conflict") return t("Deze leerling is al lid van deze klas.", "Bu öğrenci zaten sınıfın üyesi.");
  if (code === "employee_not_found") return t("Je kunt alleen actieve leerlingen uit je school toevoegen. Deze leerling is mogelijk inactief of niet beschikbaar.", "Yalnızca okulunuzdaki etkin öğrencileri ekleyebilirsiniz. Bu öğrenci devre dışı veya kullanılamıyor olabilir.");
  if (code === "team_membership_not_found") return t("Deze leerling is geen actief lid meer van deze klas.", "Bu öğrenci artık sınıfın etkin bir üyesi değil.");
  if (code === "team_not_found") return t("Deze klas is niet meer beschikbaar in je school.", "Bu sınıf artık okulunuzda kullanılamıyor.");
  if (status === 404) return t("De gevraagde gegevens zijn niet gevonden. Vernieuw de pagina en probeer opnieuw.", "İstenen kayıt bulunamadı. Sayfayı yenileyip tekrar deneyin.");
  if (status === 400) return t("Controleer de klasgegevens en probeer opnieuw.", "Sınıf bilgilerini kontrol edip tekrar deneyin.");
  if (status >= 500) return t("Klasbeheer is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Sınıf yönetimi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin.");
  return t("De klaswijziging is mislukt. Controleer de gegevens en probeer opnieuw.", "Sınıf değişikliği tamamlanamadı. Bilgileri kontrol edip tekrar deneyin.");
}
