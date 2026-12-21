import Link from "next/link";
import { LanguagePicker } from "@/components/interface-language";
import { PublicStatePage } from "@/components/auth-layout";
import { KStateCard } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";

/** Kademe 2.0 (#208): Toestandkaart met wegwijzer en één knop naar de startpagina. */
export default async function NotFound() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const signedIn = await getAuthenticatedUser().then((user) => user !== null, () => false);
  return (
    <PublicStatePage language={language} languageControl={<LanguagePicker />} showLogin={!signedIn}>
      <KStateCard illustration="not-found" headingLevel={1} titleId="not-found-title"
        title={t("Deze pagina bestaat niet", "Sayfa bulunamadı")}
        text={t("Misschien is het adres verkeerd getypt, of is de pagina verplaatst.", "Adres yanlış yazılmış ya da sayfa taşınmış olabilir.")}
        action={<Link className="k-auth-primary" href="/"><UiIcon name="home" /><span>{t("Naar de startpagina", "Ana sayfaya dön")}</span></Link>}
        help={t("Lukt het niet? Vraag het aan je leraar of schoolbeheerder.", "Olmuyor mu? Öğretmenine veya okul yöneticine sor.")} />
    </PublicStatePage>
  );
}
