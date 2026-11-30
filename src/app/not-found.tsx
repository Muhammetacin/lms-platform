import Link from "next/link";
import { LanguagePicker } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";

export default async function NotFound() {
  const t = interfaceText(await readInterfaceLanguage());
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="not-found-title">
        <h1 id="not-found-title">{t("Pagina niet gevonden", "Sayfa bulunamadı")}</h1>
        <p>{t("Deze pagina is niet beschikbaar.", "Bu sayfa kullanılamıyor.")}</p>
        <Link className="back-link" href="/">{t("Naar de startpagina", "Ana sayfaya dön")}</Link>
        <LanguagePicker />
      </section>
    </main>
  );
}
