import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import type { Metadata } from "next";
import ActivationForm from "./activation-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = interfaceText(await readInterfaceLanguage());
  return {
  title: t("Account activeren | Kademe", "Hesabı etkinleştirin | Kademe"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  };
}

export default function ActivatePage() {
  return <ActivationForm />;
}
