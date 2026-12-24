import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";

export type Translate = ReturnType<typeof interfaceText>;

/** De website opent in het Turks (besluit Muhammet, 24 december 2026); Nederlands staat op /nl/. */
export const defaultLanguage: InterfaceLanguage = "tr";
export const languages: InterfaceLanguage[] = ["tr", "nl"];
export const languagePaths: Record<InterfaceLanguage, string> = { tr: "/", nl: "/nl/" };

export function pageTitle(language: InterfaceLanguage) {
  return interfaceText(language)("Kademe, het leerplatform voor uw weekendschool", "Kademe, hafta sonu okulunuzun öğrenme platformu");
}

export function percent(value: number, language: InterfaceLanguage) {
  return language === "tr" ? `%${value}` : `${value} %`;
}
