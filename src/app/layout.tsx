import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { InterfaceLanguageProvider } from "@/components/interface-language";
import { SessionKeeper } from "@/components/session-keeper";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { getTenantContext, TenantContextError } from "@/lib/tenant-context";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import "./tokens.generated.css";
import "./globals.css";
import "./kademe-ui.css";
import "./auth-shell.css";
import "./themes.css";

// Huisstijl: Inter voor alle tekst; latin-ext voor de Turkse letters (ğ, ş, İ, ı).
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });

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
    <html lang={interfaceLocale(language)} className={inter.variable} data-theme={appearance.theme} data-theme-mode={appearance.mode}>
      <body data-organization-id={tenant?.organizationId}><InterfaceLanguageProvider language={language} appearance={appearance}>{children}{tenant ? <SessionKeeper /> : null}</InterfaceLanguageProvider></body>
    </html>
  );
}
