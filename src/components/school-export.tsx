import { UiIcon } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";

/** LMS-180 (#259): download van alle schoolgegevens op het dashboard, alleen voor de directeur en de platformbeheerder. */
export function SchoolExport({ language }: { language: InterfaceLanguage }) {
  const t = interfaceText(language);
  return (
    <section className="school-name-settings" aria-labelledby="school-export-heading">
      <h2 id="school-export-heading">{t("Alle gegevens van de school", "Okulun tüm verileri")}</h2>
      <p>{t(
        "Eén zipbestand met lijsten voor Excel (leden, klassen, cursussen, resultaten, klasboek), de lesbestanden en de profielfoto's.",
        "Excel listeleri (üyeler, sınıflar, kurslar, sonuçlar, sınıf defteri), ders dosyaları ve profil fotoğraflarını içeren tek bir zip dosyası.",
      )}</p>
      <p>{t(
        "Het bestand bevat persoonsgegevens van leerlingen: bewaar het veilig. Elke download komt in het auditlog.",
        "Dosya öğrencilerin kişisel verilerini içerir: güvenli bir yerde saklayın. Her indirme denetim kaydına yazılır.",
      )}</p>
      <a className="secondary-action" href="/api/organizations/export" download>
        <UiIcon name="download" />{t("Schoolgegevens downloaden", "Okul verilerini indir")}
      </a>
    </section>
  );
}
