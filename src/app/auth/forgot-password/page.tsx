import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import type { Metadata } from "next";
import ForgotPasswordForm from "./forgot-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Wachtwoord vergeten | Kademe", "Parolamı unuttum | Kademe"), robots: { index: false, follow: false } };
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
