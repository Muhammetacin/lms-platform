import Link from "next/link";
import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AiProposalList } from "@/components/ai-proposal-list";
import { AiSettingsForm } from "@/components/ai-settings-form";
import { AiWorkplaceForm } from "@/components/ai-workplace-form";
import { KIconTile, KPageHeader, KProgressBar, KStatTile, KStatusText } from "@/components/kademe-ui";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import type { AiPlatformView } from "@/lib/ai-generation-core";
import { getAiWorkplace } from "@/lib/ai-generation-server";
import { seesAllAiProposals } from "@/lib/ai-proposals-core";
import { parseAiWorkplacePreset } from "@/lib/ai-workplace-core";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { interfaceNumber, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "@/components/ai-quiz.css";
import "./ai-settings.css";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("AI-assistent | Kademe", "Yapay zekâ asistanı | Kademe") };
}

export const dynamic = "force-dynamic";

type AiTab = "maken" | "eerder" | "instellingen";

export default async function AiSettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const params = await searchParams;
  const one = (key: string) => typeof params[key] === "string" ? params[key] as string : undefined;
  let data: Awaited<ReturnType<typeof getAiWorkplace>>;
  try {
    data = await getAiWorkplace();
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  const { view, courses, proposals } = data;
  const requested = one("tab");
  const tab: AiTab = requested === "eerder" ? "eerder" : requested === "instellingen" && view.canManage ? "instellingen" : "maken";
  const enabled = view.canManage ? view.settings.enabled && view.configured : view.enabled;
  const usagePercent = view.canManage ? view.usage.usagePercent : view.usagePercent;
  const preset = parseAiWorkplacePreset({ soort: one("soort"), cursus: one("cursus"), les: one("les") });
  const tabs: { id: AiTab; label: string; count?: number }[] = [
    { id: "maken", label: t("Maken", "Oluştur") },
    { id: "eerder", label: t("Eerder gemaakt", "Daha önce oluşturulanlar"), count: proposals.counts.review || undefined },
    ...(view.canManage ? [{ id: "instellingen" as const, label: t("Instellingen", "Ayarlar") }] : []),
  ];

  const steps: { icon: UiIconName; text: string }[] = [
    { icon: "layers", text: t("Kies wat je wilt maken en uit welke lessen.", "Ne oluşturmak istediğinizi ve hangi derslerden seçin.") },
    { icon: "sparkle", text: t("De AI maakt een voorstel. Dat duurt meestal minder dan een halve minuut.", "Yapay zekâ bir öneri hazırlar. Bu genellikle yarım dakikadan kısa sürer.") },
    { icon: "pencil", text: t("Je kijkt het na in de gewone bouwer, past aan wat je wilt en slaat het op als concept. Pas als jij publiceert, zien leerlingen het.",
      "Normal düzenleyicide kontrol eder, istediğinizi değiştirir ve taslak olarak kaydedersiniz. Öğrenciler ancak siz yayımladığınızda görür.") },
  ];

  return (
    <div className="admin-page k-admin-page ai-settings-page ai-workplace">
      <KPageHeader
        eyebrow={t("Lesgeven", "Ders verme")}
        title={t("AI-assistent", "Yapay zekâ asistanı")}
        description={t("Laat een voorstel maken en pas het daarna zelf aan. Alles wat de AI maakt, kun je ook met de hand maken.",
          "Bir öneri oluşturun ve sonra kendiniz düzenleyin. Yapay zekânın yaptığı her şeyi elle de yapabilirsiniz.")}
      />
      <nav className="k-filter-bar ai-workplace-tabs" aria-label={t("Onderdelen van de AI-assistent", "Yapay zekâ asistanı bölümleri")}>
        {tabs.map((item) => (
          <Link key={item.id} className="k-filter-button" href={item.id === "maken" ? "/admin/ai" : `/admin/ai?tab=${item.id}`}
            aria-current={tab === item.id ? "page" : undefined} prefetch={false}>
            {item.label}{item.count ? <span className="k-filter-count">{item.count}</span> : null}
          </Link>
        ))}
      </nav>
      {view.canManage && !view.configured ? (
        <p className="k-card ai-settings-warning" role="note">
          <UiIcon name="alert" />
          <span>{t(
            "De AI-koppeling is nog niet ingesteld op de server. Voeg eerst een API-sleutel toe.",
            "Yapay zekâ bağlantısı sunucuda henüz ayarlanmadı. Önce bir API anahtarı ekleyin.",
          )}</span>
        </p>
      ) : null}

      {tab === "instellingen" && view.canManage ? <PlatformAiSettings view={view} language={language} /> : null}
      {tab === "eerder" ? <AiProposalList proposals={proposals.proposals} seesAll={seesAllAiProposals(view.canManage ? "OWNER" : data.role)} /> : null}
      {tab === "maken" ? (
        !enabled ? <AiOffCard language={language} platform={view.canManage} />
          : usagePercent >= 100 ? <AiLimitCard language={language} />
            : (
              <div className="ai-workplace-grid">
                <AiWorkplaceForm courses={courses} preset={preset} />
                <aside className="ai-workplace-aside" aria-label={t("Uitleg", "Açıklama")}>
                  <section className="k-card ai-steps" aria-labelledby="ai-steps-title">
                    <h2 id="ai-steps-title">{t("Zo werkt het", "Nasıl çalışır")}</h2>
                    <ol>
                      {steps.map((step, index) => (
                        <li key={step.icon}>
                          <KIconTile icon={step.icon} tone={index === 1 ? "accent" : "primary"} size={40} />
                          <p><span className="k-visually-hidden">{t(`Stap ${index + 1}: `, `Adım ${index + 1}: `)}</span>{step.text}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                  <AiUsageCard percent={usagePercent} language={language} />
                  <p className="k-note" data-tone="info">
                    <UiIcon name="lock" />
                    <span>{t("Alleen de inhoud van de les gaat naar de AI, nooit namen, antwoorden of resultaten van leerlingen.",
                      "Yapay zekâya yalnızca dersin içeriği gider; öğrencilerin adları, cevapları veya sonuçları asla gitmez.")}</span>
                  </p>
                </aside>
              </div>
            )
      ) : null}
    </div>
  );
}

/** Mockup rij 5: the AI is off for this school. The school sees no amount or model. */
function AiOffCard({ language, platform }: { language: InterfaceLanguage; platform: boolean }) {
  const t = interfaceText(language);
  return (
    <section className="k-card ai-workplace-state" aria-labelledby="ai-off-title">
      <KIconTile icon="pause" tone="neutral" size={56} />
      <div>
        <h2 id="ai-off-title">{t("De AI-assistent staat nog niet aan voor jullie school", "Yapay zekâ asistanı okulunuz için henüz açık değil")}</h2>
        <p className="k-muted">{platform
          ? t("Zet hem aan onder Instellingen. Alles wat de AI kan, kan intussen ook met de hand.", "Ayarlar'dan açın. Yapay zekânın yapabildiği her şey bu arada elle de yapılabilir.")
          : t("Kademe zet de AI-assistent per school aan. Wil je hem gebruiken? Vraag je directeur om contact op te nemen. Alles wat de AI kan, kun je intussen ook met de hand maken.",
            "Kademe yapay zekâ asistanını okul bazında açar. Kullanmak ister misiniz? Müdürünüzden iletişime geçmesini isteyin. Yapay zekânın yapabildiği her şeyi bu arada elle de yapabilirsiniz.")}</p>
        <p className="ai-workplace-state-actions">
          {platform ? <Link className="primary-action ui-action-with-icon" href="/admin/ai?tab=instellingen"><UiIcon name="settings" />{t("Naar Instellingen", "Ayarlara git")}</Link> : null}
          <Link className="secondary-action ui-action-with-icon" href="/admin/courses"><UiIcon name="quiz" />{t("Quiz of opdracht maken zonder AI", "Yapay zekâ olmadan test veya ödev oluştur")}</Link>
        </p>
      </div>
    </section>
  );
}

/** Mockup rij 5: this month's limit is reached. Proposals that are ready can still be reviewed. */
function AiLimitCard({ language }: { language: InterfaceLanguage }) {
  const t = interfaceText(language);
  return (
    <section className="k-card ai-workplace-state" aria-labelledby="ai-limit-title">
      <KIconTile icon="pause" tone="accent" size={56} />
      <div>
        <h2 id="ai-limit-title">{t("De limiet van deze maand is bereikt", "Bu ayın sınırına ulaşıldı")}</h2>
        <p className="k-muted">{t(`Jullie school heeft de AI deze maand zoveel gebruikt als afgesproken. ${nextMonthText(language)} Voorstellen die al klaarstaan, kun je nog nakijken en toevoegen.`,
          `Okulunuz bu ay yapay zekâyı kararlaştırılan kadar kullandı. ${nextMonthText(language)} Hazır olan önerileri hâlâ kontrol edip ekleyebilirsiniz.`)}</p>
        <p className="ai-workplace-state-actions">
          <Link className="primary-action ui-action-with-icon" href="/admin/ai?tab=eerder"><UiIcon name="clock" />{t("Eerder gemaakt bekijken", "Daha önce oluşturulanları gör")}</Link>
          <Link className="secondary-action ui-action-with-icon" href="/admin/courses"><UiIcon name="quiz" />{t("Quiz maken zonder AI", "Yapay zekâ olmadan test oluştur")}</Link>
        </p>
        <p className="k-muted">{t("Lukt een voorstel niet, bijvoorbeeld bij een storing, dan telt het niet mee voor de limiet.", "Bir öneri başarısız olursa, örneğin bir arızada, sınıra sayılmaz.")}</p>
      </div>
    </section>
  );
}

function nextMonthText(language: InterfaceLanguage) {
  const t = interfaceText(language);
  const next = new Date();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const date = new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "nl-BE", { day: "numeric", month: "long", timeZone: "Europe/Brussels" }).format(next);
  return t(`Op ${date} kan het weer.`, `${date} tarihinde yeniden kullanılabilir.`);
}

/** v1.6.0: the school sees its usage only as a percentage of the month's limit, never an amount or model. */
function AiUsageCard({ percent, language }: { percent: number; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const nextMonth = new Date();
  nextMonth.setUTCDate(1);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const month = new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "nl-BE", { day: "numeric", month: "long", timeZone: "Europe/Brussels" }).format(nextMonth);
  return (
    <div className="k-card ai-budget ai-usage-card">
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
