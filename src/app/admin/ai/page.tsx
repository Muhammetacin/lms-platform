import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AiSettingsForm } from "@/components/ai-settings-form";
import { PageHeader } from "@/components/page-header";
import { getAiSettingsView } from "@/lib/ai-generation-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "./ai-settings.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("AI-assistent | LMS Platform", "Yapay zekâ asistanı | LMS Platform") };
}

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const dollars = interfaceNumber(language, { style: "currency", currency: "USD" });
  let view: Awaited<ReturnType<typeof getAiSettingsView>>;
  try {
    view = await getAiSettingsView();
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  const { settings, usage } = view;

  return (
    <div className="admin-page ai-settings-page">
      <PageHeader title={t("AI-assistent", "Yapay zekâ asistanı")} eyebrow={t("Instellingen", "Ayarlar")} />
      <p className="ai-settings-context">
        {t(
          "Leraren laten de AI een concept maken op basis van de eigen lesinhoud. De leraar controleert het concept altijd voordat leerlingen het zien. Gegevens van leerlingen gaan nooit naar de AI.",
          "Öğretmenler yapay zekâya kendi ders içeriklerinden bir taslak hazırlatır. Öğretmen taslağı öğrenciler görmeden önce her zaman kontrol eder. Öğrenci bilgileri asla yapay zekâya gönderilmez.",
        )}
      </p>
      {!view.configured ? (
        <p className="ai-settings-warning" role="note">
          {t(
            "De AI-koppeling is nog niet ingesteld op de server. Vraag de platformbeheerder om een API-sleutel toe te voegen.",
            "Yapay zekâ bağlantısı sunucuda henüz ayarlanmadı. Platform yöneticisinden bir API anahtarı eklemesini isteyin.",
          )}
        </p>
      ) : null}
      <dl className="ai-settings-usage" aria-label={t("Verbruik deze maand", "Bu ayki kullanım")}>
        <div>
          <dt>{t("Status", "Durum")}</dt>
          <dd>{settings.enabled ? t("Ingeschakeld", "Etkin") : t("Uitgeschakeld", "Devre dışı")}</dd>
        </div>
        <div>
          <dt>{t("Verbruik deze maand", "Bu ayki kullanım")}</dt>
          <dd>{dollars.format(usage.monthCostCents / 100)} {t("van", "/")} {dollars.format(settings.monthlyBudgetCents / 100)}</dd>
        </div>
        <div>
          <dt>{t("Generaties deze maand", "Bu ayki üretimler")}</dt>
          <dd>{interfaceNumber(language).format(usage.monthGenerations)}</dd>
        </div>
        <div>
          <dt>{t("Model", "Model")}</dt>
          <dd>{view.model}</dd>
        </div>
      </dl>
      {view.canManage ? <AiSettingsForm settings={settings} /> : (
        <p className="ai-settings-context">
          {t(
            "Alleen de schoolbeheerder of directeur kan deze instellingen wijzigen.",
            "Bu ayarları yalnızca okul yöneticisi veya müdür değiştirebilir.",
          )}
        </p>
      )}
    </div>
  );
}
