import type { Metadata } from "next";
import { LanguagePicker } from "@/components/interface-language";
import { PrivacyView } from "@/components/privacy-view";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { readSupportEmail } from "@/lib/support-contact";
import "./privacy.css";

/** LMS-157 (#167): public privacy and cookie statement, readable without signing in. */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Privacy en cookies | Kademe", "Gizlilik ve çerezler | Kademe") };
}

export default async function PrivacyPage() {
  const language = await readInterfaceLanguage();
  return <PrivacyView language={language} languageControl={<LanguagePicker />} supportEmail={readSupportEmail(process.env.SUPPORT_EMAIL)} />;
}
