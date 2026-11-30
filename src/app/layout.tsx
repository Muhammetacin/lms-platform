import type { Metadata } from "next";
import { InterfaceLanguageProvider } from "@/components/interface-language";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return {
    title: "LMS Platform",
    description: t("Leerplatform voor organisaties en hun medewerkers.", "Kuruluşlar ve çalışanları için eğitim platformu."),
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = await readInterfaceLanguage();
  return (
    <html lang={interfaceLocale(language)}>
      <body><InterfaceLanguageProvider language={language}>{children}</InterfaceLanguageProvider></body>
    </html>
  );
}
