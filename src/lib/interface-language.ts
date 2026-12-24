export type InterfaceLanguage = "nl" | "tr";

export const interfaceLanguageCookie = "lms-interface-language";

/** Turks voor wie nog geen (geldige) taal koos; een eigen keuze staat in de cookie. */
export const defaultInterfaceLanguage: InterfaceLanguage = "tr";

export function parseInterfaceLanguage(value: string | undefined): InterfaceLanguage {
  return value === "nl" || value === "tr" ? value : defaultInterfaceLanguage;
}

/** For a mail to someone whose own language is unknown: the sender's language first, then the other one. */
export function bothLanguages(first: InterfaceLanguage): InterfaceLanguage[] {
  return first === "tr" ? ["tr", "nl"] : ["nl", "tr"];
}

export function interfaceLocale(language: InterfaceLanguage) {
  return language === "tr" ? "tr-TR" : "nl-BE";
}

const translations = {
  nl: (dutch: string, _turkish: string) => dutch,
  tr: (_dutch: string, turkish: string) => turkish,
};

export function interfaceText(language: InterfaceLanguage) {
  return translations[language];
}

export function interfaceNumber(language: InterfaceLanguage, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(interfaceLocale(language), options);
}

export function organizationRoleLabel(role: "OWNER" | "ADMIN" | "COACH" | "MEMBER", language: InterfaceLanguage) {
  const t = interfaceText(language);
  const labels = {
    OWNER: t("Directeur", "Müdür"),
    ADMIN: t("Schoolbeheerder", "Okul yöneticisi"),
    COACH: t("Leraar", "Öğretmen"),
    MEMBER: t("Leerling", "Öğrenci"),
  };
  return labels[role];
}
