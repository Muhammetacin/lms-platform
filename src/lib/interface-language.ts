export type InterfaceLanguage = "nl" | "tr";

export const interfaceLanguageCookie = "lms-interface-language";

export function parseInterfaceLanguage(value: string | undefined): InterfaceLanguage {
  return value === "tr" ? "tr" : "nl";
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

export function organizationRoleLabel(role: "OWNER" | "ADMIN" | "MEMBER", language: InterfaceLanguage) {
  const t = interfaceText(language);
  const labels = {
    OWNER: t("Eigenaar", "Kuruluş sahibi"),
    ADMIN: t("Beheerder", "Yönetici"),
    MEMBER: t("Lid", "Üye"),
  };
  return labels[role];
}
