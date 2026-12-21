import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LanguagePicker } from "@/components/interface-language";
import { PrivacyView } from "@/components/privacy-view";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { hasAcceptedPrivacy, PRIVACY_VERSION } from "@/lib/privacy-consent-core";
import { readSupportEmail } from "@/lib/support-contact";
import { PrivacyConsentForm } from "./privacy-consent-form";
import "../privacy.css";

/** LMS-179 (#228): a signed-in user confirms the privacy statement before using Kademe. */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Privacyverklaring bevestigen | Kademe", "Gizlilik açıklamasını onayla | Kademe"), robots: { index: false, follow: false } };
}

export default async function PrivacyConsentPage() {
  const user = await getAuthenticatedUser().catch(() => null);
  if (!user) redirect("/login");
  if (hasAcceptedPrivacy(user.privacyAcceptedVersion)) redirect("/");
  const language = await readInterfaceLanguage();
  return (
    <PrivacyView language={language} languageControl={<LanguagePicker />} supportEmail={readSupportEmail(process.env.SUPPORT_EMAIL)}
      consent={<PrivacyConsentForm version={PRIVACY_VERSION} />} />
  );
}
