import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";
import type { Employee } from "./employee-management-core.ts";
import type { EmployeeProfile } from "./employee-profile-core.ts";

export type EmployeeProfileDraft = {
  employeeName: string;
  jobTitle: string;
  department: string;
  phone: string;
  employeeNumber: string;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function employeeApiErrorMessage(status: number, body: unknown, language: InterfaceLanguage = "nl"): string {
  const t = interfaceText(language);
  const code = isRecord(body) && typeof body.error === "string" ? body.error : "";
  if (status === 401) return t("Je sessie is verlopen. Meld je opnieuw aan.", "Oturumunuz sona erdi. Yeniden oturum açın.");
  if (status === 403) return t("Je mag geen leerlingen meer beheren.", "Artık öğrencileri yönetme izniniz yok.");
  if (status === 404) return t("Deze leerling is niet meer beschikbaar in je school.", "Bu öğrenci artık okulunuzda kullanılamıyor.");
  if (code === "employee_invitation_unavailable") return t("Deze leerling kan geen activatie-uitnodiging ontvangen. Het account is mogelijk al actief.", "Bu öğrenciye etkinleştirme daveti gönderilemiyor. Hesap zaten etkin olabilir.");
  if (code === "invitation_delivery_unavailable") return t("Uitnodigingsmail is niet ingesteld. Neem contact op met je beheerder voordat je opnieuw probeert.", "Davet e-postası yapılandırılmamış. Tekrar denemeden önce yöneticinizle iletişime geçin.");
  if (code === "invitation_delivery_failed") return t("De e-mailprovider kon de uitnodiging niet accepteren. Probeer het zo opnieuw.", "E-posta sağlayıcısı daveti kabul edemedi. Biraz sonra tekrar deneyin.");
  if (code === "employee_already_exists") return t("Dit e-mailadres is al in gebruik binnen je school.", "Bu e-posta adresi okulunuzda zaten kullanılıyor.");
  if (code === "employee_number_already_exists") return t("Dit leerlingnummer is al in gebruik binnen je school.", "Bu öğrenci numarası okulunuzda zaten kullanılıyor.");
  if (code === "last_owner_required") return t("Je kunt de laatste actieve directeur niet deactiveren.", "Son etkin müdürü devre dışı bırakamazsınız.");
  if (code === "employee_must_be_inactive") return t("Deactiveer de leerling voordat je het profiel verwijdert.", "Profili silmeden önce öğrenciyi devre dışı bırakın.");
  if (status === 400) return t("Controleer de leerlinggegevens en probeer opnieuw.", "Öğrencinin bilgilerini kontrol edip tekrar deneyin.");
  if (status >= 500) return t("Leerlingenbeheer is tijdelijk niet beschikbaar. Probeer het zo opnieuw.", "Öğrenci yönetimi geçici olarak kullanılamıyor. Biraz sonra tekrar deneyin.");
  return t("De wijziging is mislukt. Controleer de gegevens en probeer opnieuw.", "Değişiklik tamamlanamadı. Bilgileri kontrol edip tekrar deneyin.");
}

export function employeeImportErrorMessages(body: unknown, language: InterfaceLanguage = "nl"): string[] {
  const t = interfaceText(language);
  if (!isRecord(body) || !Array.isArray(body.errors)) {
    return [t("De import kon niet worden gevalideerd. Controleer het CSV-formaat en probeer opnieuw.", "İçe aktarma doğrulanamadı. CSV biçimini kontrol edip tekrar deneyin.")];
  }

  const importCodes: Record<string, string> = {
    invalid_multipart: t("Kies een CSV-bestand en probeer opnieuw.", "Bir CSV dosyası seçip tekrar deneyin."),
    invalid_file: t("Upload één CSV-bestand.", "Tek bir CSV dosyası yükleyin."),
    file_too_large: t("Het CSV-bestand mag maximaal 1 MiB groot zijn.", "CSV dosyası en fazla 1 MiB olabilir."),
    invalid_utf8: t("Gebruik geldige UTF-8-tekst in het CSV-bestand.", "CSV dosyasında geçerli UTF-8 metni kullanın."),
    empty_file: t("Het gekozen CSV-bestand is leeg.", "Seçilen CSV dosyası boş."),
    no_employee_rows: t("Voeg minstens één leerlingrij toe onder de kolomkoppen.", "Başlık satırının altına en az bir öğrenci satırı ekleyin."),
    malformed_csv: t("De CSV-structuur is ongeldig. Controleer de aanhalingstekens en het aantal velden per rij.", "CSV yapısı geçersiz. Tırnak işaretlerini ve satırlardaki alan sayısını kontrol edin."),
    too_many_rows: t("Een CSV-import kan maximaal 500 leerlingen bevatten.", "Bir CSV dosyası en fazla 500 öğrenci içerebilir."),
    duplicate_header: t("Elke CSV-kolomkop mag maar één keer voorkomen.", "Her CSV sütun başlığı yalnızca bir kez kullanılabilir."),
    unsupported_header: t("Verwijder ongeldige kolommen. Gebruik email, name, jobTitle, department, phone, employeeNumber en class.", "Desteklenmeyen sütunları kaldırın. email, name, jobTitle, department, phone, employeeNumber ve class kullanın."),
    missing_required_header: t("De kolommen email en name zijn verplicht.", "email ve name sütunları zorunludur."),
    column_count_mismatch: t("Deze rij heeft een ander aantal velden dan de kopregel.", "Bu satırdaki alan sayısı başlık satırıyla uyuşmuyor."),
    invalid_email: t("Voer een geldig e-mailadres in.", "Geçerli bir e-posta adresi girin."),
    duplicate_email: t("Dit e-mailadres komt meer dan één keer voor in het CSV-bestand.", "Bu e-posta adresi CSV dosyasında birden fazla kez kullanılmış."),
    employee_already_exists: t("Dit e-mailadres is al in gebruik binnen je school.", "Bu e-posta adresi okulunuzda zaten kullanılıyor."),
    invalid_name: t("Voer een naam van 2 tot 120 tekens in.", "2–120 karakter arasında bir ad girin."),
    invalid_jobTitle: t("Gebruik maximaal 120 tekens voor de functie, zonder controletekens.", "Görev için kontrol karakteri olmadan en fazla 120 karakter kullanın."),
    invalid_department: t("Gebruik maximaal 120 tekens voor de groep, zonder controletekens.", "Grup için kontrol karakteri olmadan en fazla 120 karakter kullanın."),
    invalid_phone: t("Gebruik maximaal 120 tekens voor het telefoonnummer, zonder controletekens.", "Telefon numarası için kontrol karakteri olmadan en fazla 120 karakter kullanın."),
    invalid_employeeNumber: t("Gebruik maximaal 120 tekens voor het leerlingnummer, zonder controletekens.", "Öğrenci numarası için kontrol karakteri olmadan en fazla 120 karakter kullanın."),
    class_not_found: t("Deze klas bestaat niet of is gearchiveerd. Maak eerst de klas aan of verbeter de naam.", "Bu sınıf yok veya arşivlenmiş. Önce sınıfı oluşturun veya adı düzeltin."),
    duplicate_employee_number: t("Dit leerlingnummer komt meer dan één keer voor in het CSV-bestand.", "Bu öğrenci numarası CSV dosyasında birden fazla kez kullanılmış."),
    employee_number_conflict: t("Dit leerlingnummer is al in gebruik binnen je school.", "Bu öğrenci numarası okulunuzda zaten kullanılıyor."),
  };

  return body.errors.slice(0, 12).flatMap((item) => {
    if (!isRecord(item)) return [];
    const row = typeof item.row === "number" ? item.row : 0;
    const field = typeof item.field === "string" ? item.field : "file";
    const code = typeof item.code === "string" ? item.code : "";
    const message = importCodes[code] ?? t("Controleer deze waarde en probeer opnieuw.", "Bu değeri kontrol edip tekrar deneyin.");
    const location = row > 1 ? t(`Rij ${row}, ${field}`, `Satır ${row}, ${field}`) : field === "file" ? t("Bestand", "Dosya") : t(`Kolomkop, ${field}`, `Sütun başlığı, ${field}`);
    return [`${location}: ${message}`];
  });
}

export function employeeImportApiErrorMessage(status: number, body: unknown, language: InterfaceLanguage = "nl"): string[] {
  const t = interfaceText(language);
  if (status === 401 || status === 403) return [employeeApiErrorMessage(status, body, language)];
  if (isRecord(body) && (body.error === "employee_import_invalid" || body.error === "employee_import_conflict")) {
    return employeeImportErrorMessages(body, language);
  }
  if (status === 413) return [t("Het CSV-bestand mag maximaal 1 MiB groot zijn.", "CSV dosyası en fazla 1 MiB olabilir.")];
  if (status >= 500) return [t("De import kon niet worden bevestigd. Controleer de leerlingenlijst voordat je opnieuw probeert.", "İçe aktarma doğrulanamadı. Tekrar denemeden önce öğrenci listesini kontrol edin.")];
  return [t("Het CSV-bestand kon niet worden geïmporteerd. Controleer het bestand en probeer opnieuw.", "CSV dosyası içe aktarılamadı. Dosyayı kontrol edip tekrar deneyin.")];
}

export function profileDraftFrom(profile: EmployeeProfile): EmployeeProfileDraft {
  return {
    employeeName: profile.employeeName ?? "",
    jobTitle: profile.jobTitle ?? "",
    department: profile.department ?? "",
    phone: profile.phone ?? "",
    employeeNumber: profile.employeeNumber ?? "",
  };
}

export function validateEmployeeProfileDraft(
  draft: EmployeeProfileDraft,
  requireEmployeeName = true,
  language: InterfaceLanguage = "nl",
): Partial<Record<keyof EmployeeProfileDraft, string>> {
  const t = interfaceText(language);
  const errors: Partial<Record<keyof EmployeeProfileDraft, string>> = {};
  const employeeName = draft.employeeName.trim();
  const nameLength = [...employeeName].length;
  if ((requireEmployeeName || nameLength > 0)
    && (nameLength < 2 || nameLength > 120 || /[\u0000-\u001f\u007f-\u009f\p{Cs}]/u.test(employeeName))) {
    errors.employeeName = t("Voer een naam van 2 tot 120 tekens in.", "2–120 karakter arasında bir ad girin.");
  }
  for (const field of ["jobTitle", "department", "phone", "employeeNumber"] as const) {
    const value = draft[field].trim();
    if ([...value].length > 120 || /[\u0000-\u001f\u007f-\u009f\p{Cs}]/u.test(value)) {
      errors[field] = t("Gebruik maximaal 120 tekens, zonder controletekens.", "Kontrol karakteri olmadan en fazla 120 karakter kullanın.");
    }
  }
  return errors;
}

export function profilePatchFrom(draft: EmployeeProfileDraft): Record<string, string | null> {
  const optional = (value: string) => value.trim() || null;
  return {
    ...(draft.employeeName.trim() ? { employeeName: draft.employeeName.trim() } : {}),
    jobTitle: optional(draft.jobTitle),
    department: optional(draft.department),
    phone: optional(draft.phone),
    employeeNumber: optional(draft.employeeNumber),
  };
}

export function employeeDisplayName(employee: Pick<Employee, "name" | "email">): string {
  return employee.name?.trim() || employee.email;
}
