import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import type { Metadata } from "next";
import FirstLoginForm from "./first-login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return {
  title: t("Account activeren | Kademe", "Hesabı etkinleştir | Kademe"),
  robots: { index: false, follow: false },
  };
}

export default function FirstLoginPage() {
  return <FirstLoginForm />;
}
