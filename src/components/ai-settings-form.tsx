"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon } from "@/components/ui-icon";
import { aiModelOptions, aiSettingsLimits, parseAiSettingsUpdate, type AiSettings } from "@/lib/ai-generation-core";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

export function AiSettingsForm({ settings, defaultModel }: { settings: AiSettings; defaultModel: string }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [model, setModel] = useState(settings.model ?? "");
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [budget, setBudget] = useState((settings.monthlyBudgetCents / 100).toString());
  const [limit, setLimit] = useState(settings.dailyLimitPerMember.toString());
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const update = parseAiSettingsUpdate({
      enabled,
      monthlyBudgetCents: Math.round(Number(budget.replace(",", ".")) * 100),
      dailyLimitPerMember: Number(limit),
      model: model || null,
    });
    if (!update || budget.trim() === "" || limit.trim() === "") {
      setError(t(
        `Vul een budget tussen 0 en ${aiSettingsLimits.maxMonthlyBudgetCents / 100} dollar en een limiet tussen 1 en ${aiSettingsLimits.maxDailyLimitPerMember} in.`,
        `0 ile ${aiSettingsLimits.maxMonthlyBudgetCents / 100} dolar arasında bir bütçe ve 1 ile ${aiSettingsLimits.maxDailyLimitPerMember} arasında bir sınır girin.`,
      ));
      return;
    }
    setError("");
    setSaved(false);
    setPending(true);
    try {
      const response = await tenantFetch("/api/organizations/ai-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(update),
      });
      if (response.status === 401) router.replace("/login");
      else if (!response.ok) setError(t("Opslaan is niet gelukt. Probeer opnieuw.", "Kaydedilemedi. Tekrar deneyin."));
      else {
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError(t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="k-card ai-settings-form" onSubmit={submit} aria-labelledby="ai-settings-title">
      <h2 id="ai-settings-title">{t("Instellingen voor de school", "Okul ayarları")}</h2>
      {/* v1.4.27 (#215d): schakelaar met uitleg, zoals de instellingen van een klas. */}
      <div className="team-switch-row">
        <button type="button" role="switch" aria-checked={enabled} aria-describedby="ai-enabled-hint" className="learning-settings-switch team-switch"
          disabled={pending} onClick={() => { setEnabled((value) => !value); setSaved(false); }}>
          <span aria-hidden="true" className="learning-settings-switch-track"><span /></span>
          <span>{t("AI-assistent inschakelen voor leraren", "Öğretmenler için yapay zekâ asistanını etkinleştir")}</span>
        </button>
        <p className="k-muted" id="ai-enabled-hint">{t(
          "Aan: leraren zien in de quiz-, taak- en cursuseditor een knop om een voorstel te laten maken. Uit: alles blijft met de hand mogelijk.",
          "Açık: öğretmenler test, ödev ve kurs düzenleyicisinde öneri oluşturma düğmesini görür. Kapalı: her şey elle yapılabilir.")}</p>
      </div>
      <div className="ai-settings-fields">
        <div className="form-field">
          <label>
            {t("Maandbudget voor de school (in dollar)", "Okul için aylık bütçe (dolar)")}
            <input type="number" inputMode="decimal" min={0} max={aiSettingsLimits.maxMonthlyBudgetCents / 100} step="0.01"
              value={budget} disabled={pending} onChange={(event) => { setBudget(event.currentTarget.value); setSaved(false); }} required />
          </label>
        </div>
        <div className="form-field">
          <label>
            {t("Maximum aantal generaties per leraar per dag", "Öğretmen başına günlük en fazla üretim sayısı")}
            <input type="number" inputMode="numeric" min={1} max={aiSettingsLimits.maxDailyLimitPerMember} step={1}
              value={limit} disabled={pending} onChange={(event) => { setLimit(event.currentTarget.value); setSaved(false); }} required />
          </label>
        </div>
        {/* v1.6.0: model per school, only for the platform administrator. */}
        <div className="form-field">
          <label>
            {t("AI-model", "Yapay zekâ modeli")}
            <CourseBuilderSelect label={t("AI-model", "Yapay zekâ modeli")} value={model} disabled={pending}
              onValueChange={(value) => { setModel(value); setSaved(false); }}
              options={[
                { value: "", label: `${t("Server", "Sunucu")}: ${aiModelOptions.find((option) => option.model === defaultModel)?.[language] ?? defaultModel}` },
                ...aiModelOptions.map((option) => ({ value: option.model, label: option[language] })),
              ]} />
          </label>
        </div>
      </div>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <p className="k-inline-success" role="status">{saved ? <><UiIcon name="checkCircle" />{t("Instellingen opgeslagen.", "Ayarlar kaydedildi.")}</> : null}</p>
      <div>
        <button type="submit" className="primary-action ui-action-with-icon" disabled={pending}>
          <UiIcon name="check" />{pending ? t("Opslaan…", "Kaydediliyor…") : t("Opslaan", "Kaydet")}
        </button>
      </div>
    </form>
  );
}
