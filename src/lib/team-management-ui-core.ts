import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

export type TeamListItem = {
  id: string;
  name: string;
  description: string | null;
};

export type TeamMemberItem = {
  id: string;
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
    errors.name = t("Voer een teamnaam van 2 tot 120 tekens in, zonder controletekens.", "Kontrol karakteri içermeyen 2–120 karakterlik bir ekip adı girin.");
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
  if (status === 403) return t("Je hebt geen toestemming meer om teams te beheren.", "Artık ekipleri yönetme izniniz yok.");
  if (code === "team_name_conflict") return t("Er bestaat al een team met deze naam in je organisatie.", "Kuruluşunuzda aynı ada sahip bir ekip zaten var.");
  if (code === "team_membership_conflict") return t("Deze medewerker is al lid van dit team.", "Bu çalışan zaten ekibin üyesi.");
  if (code === "employee_not_found") return t("Je kunt alleen actieve medewerkers uit je organisatie toevoegen. Deze medewerker is mogelijk inactief of niet beschikbaar.", "Yalnızca kuruluşunuzdaki etkin çalışanları ekleyebilirsiniz. Bu çalışan devre dışı veya kullanılamıyor olabilir.");
  if (code === "team_membership_not_found") return t("Deze medewerker is geen actief lid meer van dit team.", "Bu çalışan artık ekibin etkin bir üyesi değil.");
  if (code === "team_not_found") return t("Dit team is niet meer beschikbaar in je organisatie.", "Bu ekip artık kuruluşunuzda kullanılamıyor.");
  if (status === 404) return t("De gevraagde gegevens zijn niet gevonden. Vernieuw de pagina en probeer opnieuw.", "İstenen kayıt bulunamadı. Sayfayı yenileyip tekrar deneyin.");
  if (status === 400) return t("Controleer de teamgegevens en probeer opnieuw.", "Ekip bilgilerini kontrol edip tekrar deneyin.");
  if (status >= 500) return t("Teambeheer is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Ekip yönetimi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin.");
  return t("De teamwijziging is mislukt. Controleer de gegevens en probeer opnieuw.", "Ekip değişikliği tamamlanamadı. Bilgileri kontrol edip tekrar deneyin.");
}
