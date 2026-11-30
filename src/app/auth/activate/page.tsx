import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import type { Metadata } from "next";
import ActivationForm from "./activation-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return {
  title: t("Account activeren | LMS Platform", "Hesabı etkinleştirin | LMS Platform"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  };
}

export default function ActivatePage() {
  return <ActivationForm />;
}
