import type { Metadata } from "next";
import { InterfaceLanguageProvider } from "@/components/interface-language";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { getTenantContext, TenantContextError } from "@/lib/tenant-context";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import "./globals.css";
import "./themes.generated.css";
import "./themes.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return {
    title: "Kademe",
    description: t("Leerplatform voor scholen en hun leerlingen.", "Okullar ve öğrencileri için eğitim platformu."),
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [language, appearance, tenant] = await Promise.all([
    readInterfaceLanguage(),
    readInterfaceAppearance(),
    getTenantContext().catch((error: unknown) => {
      if (error instanceof TenantContextError) return null;
      throw error;
    }),
  ]);
  return (
    <html lang={interfaceLocale(language)} data-theme={appearance.theme} data-theme-mode={appearance.mode}>
      <body data-organization-id={tenant?.organizationId}><InterfaceLanguageProvider language={language} appearance={appearance}>{children}</InterfaceLanguageProvider></body>
    </html>
  );
}
