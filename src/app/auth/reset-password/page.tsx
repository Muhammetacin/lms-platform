import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import type { Metadata } from "next";
import ResetPasswordForm from "./reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Nieuw wachtwoord | Kademe", "Yeni parola | Kademe"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
