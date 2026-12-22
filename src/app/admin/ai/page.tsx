import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AiSettingsForm } from "@/components/ai-settings-form";
import { KIconTile, KPageHeader, KProgressBar, KStatTile, KStatusText } from "@/components/kademe-ui";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import type { AiPlatformView } from "@/lib/ai-generation-core";
import { getAiSettingsView } from "@/lib/ai-generation-server";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "./ai-settings.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("AI-assistent | Kademe", "Yapay zekâ asistanı | Kademe") };
}

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  let view: Awaited<ReturnType<typeof getAiSettingsView>>;
  try {
    view = await getAiSettingsView();
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }

  const steps: { icon: UiIconName; title: string; text: string }[] = [
    { icon: "layers", title: t("Kies een les", "Bir ders seçin"), text: t("Open een quiz, taak of cursus en klik op de AI-knop. De AI leest alleen de lesinhoud.", "Bir test, ödev veya kurs açın ve yapay zekâ düğmesine tıklayın. Yapay zekâ yalnızca ders içeriğini okur.") },
    { icon: "sparkle", title: t("Laat een voorstel maken", "Öneri oluşturun"), text: t("Je krijgt een concept met vragen of opdrachten. Leerlingen zien nog niets.", "Sorular veya ödevler içeren bir taslak alırsınız. Öğrenciler henüz hiçbir şey görmez.") },
    { icon: "pencil", title: t("Controleer en pas aan", "Kontrol edin ve düzenleyin"), text: t("Pas alles aan zoals een quiz die je zelf maakt. Pas na jouw akkoord komt het in de les.", "Kendi hazırladığınız bir test gibi her şeyi düzenleyin. Onayınızdan sonra derse eklenir.") },
  ];

  return (
    <div className="admin-page k-admin-page ai-settings-page">
      <KPageHeader
        eyebrow={t("Lesgeven", "Ders verme")}
        title={t("AI-assistent", "Yapay zekâ asistanı")}
        description={t("Laat een voorstel maken en pas het daarna zelf aan. Alles kan ook met de hand. Gegevens van leerlingen gaan nooit naar de AI.",
          "Bir öneri oluşturun ve sonra kendiniz düzenleyin. Her şey elle de yapılabilir. Öğrenci bilgileri asla yapay zekâya gönderilmez.")}
      />
      {view.canManage && !view.configured ? (
        <p className="k-card ai-settings-warning" role="note">
          <UiIcon name="alert" />
          <span>{t(
            "De AI-koppeling is nog niet ingesteld op de server. Voeg eerst een API-sleutel toe.",
            "Yapay zekâ bağlantısı sunucuda henüz ayarlanmadı. Önce bir API anahtarı ekleyin.",
          )}</span>
        </p>
      ) : null}
      <section className="k-card ai-steps" aria-labelledby="ai-steps-title">
        <h2 id="ai-steps-title">{t("Zo werkt het", "Nasıl çalışır")}</h2>
        <ol>
          {steps.map((step, index) => (
            <li key={step.icon}>
              <KIconTile icon={step.icon} tone={index === 1 ? "accent" : "primary"} size={40} />
              <div>
                <h3><span className="k-visually-hidden">{t(`Stap ${index + 1}: `, `Adım ${index + 1}: `)}</span>{step.title}</h3>
                <p className="k-muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      {view.canManage ? <PlatformAiSettings view={view} language={language} /> : (
        <section className="k-stat-row" aria-label={t("AI voor deze school", "Bu okul için yapay zekâ")}>
          <AiStatusTile enabled={view.enabled} language={language} />
          {view.enabled ? <AiUsageCard percent={view.usagePercent} language={language} /> : null}
          <p className="k-note" data-tone="info">
            <UiIcon name="info" />
            <span>{view.enabled
              ? t("De platformbeheerder heeft de AI-assistent voor deze school aangezet.", "Platform yöneticisi yapay zekâ asistanını bu okul için açtı.")
              : t("Alleen de platformbeheerder kan de AI-assistent voor deze school aanzetten. Alles blijft met de hand mogelijk.",
                "Yapay zekâ asistanını bu okul için yalnızca platform yöneticisi açabilir. Her şey elle yapılabilir.")}</span>
          </p>
        </section>
      )}
    </div>
  );
}

/** v1.6.0: the school sees its usage only as a percentage of the month's limit, never an amount or model. */
function AiUsageCard({ percent, language }: { percent: number; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const nextMonth = new Date();
  nextMonth.setUTCDate(1);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const month = new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "nl-BE", { day: "numeric", month: "long", timeZone: "Europe/Brussels" }).format(nextMonth);
  return (
    <div className="k-card ai-budget">
      <p className="ai-budget-label">{t("Gebruik deze maand", "Bu ayki kullanım")}</p>
      <p className="ai-budget-value">{percent} %</p>
      <KProgressBar done={percent} total={100} language={language} label={t("Gebruik van de maandlimiet van de school", "Okulun aylık sınırının kullanımı")} text={`${percent} %`} />
      <p className="k-muted">{percent >= 100
        ? t(`De limiet van deze maand is bereikt. Op ${month} kan het weer.`, `Bu ayın sınırına ulaşıldı. ${month} tarihinde yeniden kullanılabilir.`)
        : t(`Van de gebruikslimiet van jullie school. Op ${month} begint een nieuwe maand.`, `Okulunuzun kullanım sınırından. ${month} tarihinde yeni ay başlar.`)}</p>
    </div>
  );
}

function AiStatusTile({ enabled, language }: { enabled: boolean; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  return (
    <KStatTile neutral={!enabled} visual={<KIconTile icon={enabled ? "checkCircle" : "pause"} tone={enabled ? "success" : "neutral"} size={40} />}
      value={enabled ? t("Aan", "Açık") : t("Uit", "Kapalı")} label={t("AI voor leraren", "Öğretmenler için yapay zekâ")}
      hint={enabled ? t("Ingeschakeld", "Etkin") : t("Uitgeschakeld", "Devre dışı")} />
  );
}

/** Budget, usage, model and the switch: only the platform administrator gets this data (v1.4.34). */
function PlatformAiSettings({ view, language }: { view: AiPlatformView; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const dollars = interfaceNumber(language, { style: "currency", currency: "USD" });
  const { settings, usage } = view;
  const overBudget = settings.monthlyBudgetCents > 0 && usage.monthCostCents >= settings.monthlyBudgetCents;
  return (
    <>
      <section className="k-stat-row ai-usage" aria-label={t("Verbruik deze maand", "Bu ayki kullanım")}>
        <AiStatusTile enabled={settings.enabled} language={language} />
        <KStatTile neutral={usage.monthGenerations === 0} visual={<KIconTile icon="sparkle" tone={usage.monthGenerations ? "accent" : "neutral"} size={40} />}
          value={interfaceNumber(language).format(usage.monthGenerations)} label={t("Generaties deze maand", "Bu ayki üretimler")} hint={view.model} />
        <div className="k-card ai-budget">
          <p className="ai-budget-label">{t("Verbruik deze maand", "Bu ayki kullanım")}</p>
          <p className="ai-budget-value">{dollars.format(usage.monthCostCents / 100)} <span className="k-muted">{t("van", "/")} {dollars.format(settings.monthlyBudgetCents / 100)}</span></p>
          <KProgressBar done={Math.min(usage.monthCostCents, settings.monthlyBudgetCents)} total={settings.monthlyBudgetCents} language={language}
            label={t("Verbruik van het maandbudget", "Aylık bütçe kullanımı")}
            text={settings.monthlyBudgetCents > 0 ? `${Math.min(100, Math.round((usage.monthCostCents / settings.monthlyBudgetCents) * 100))} %` : t("Geen budget", "Bütçe yok")} />
          {overBudget ? <KStatusText status="warning">{t("Budget op: nieuwe voorstellen kunnen pas volgende maand.", "Bütçe doldu: yeni öneriler gelecek ay.")}</KStatusText> : null}
        </div>
      </section>
      <AiSettingsForm settings={settings} defaultModel={view.defaultModel} />
    </>
  );
}
