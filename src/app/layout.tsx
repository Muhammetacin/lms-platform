import type { Metadata } from "next";
import { InterfaceLanguageProvider } from "@/components/interface-language";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { getTenantContext, TenantContextError } from "@/lib/tenant-context";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return {
    title: "LMS Platform",
    description: t("Leerplatform voor organisaties en hun medewerkers.", "Kuruluşlar ve çalışanları için eğitim platformu."),
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [language, tenant] = await Promise.all([
    readInterfaceLanguage(),
    getTenantContext().catch((error: unknown) => {
      if (error instanceof TenantContextError) return null;
      throw error;
    }),
  ]);
  return (
    <html lang={interfaceLocale(language)}>
      <body data-organization-id={tenant?.organizationId}><InterfaceLanguageProvider language={language}>{children}</InterfaceLanguageProvider></body>
    </html>
  );
}
