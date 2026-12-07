"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { aiSettingsLimits, parseAiSettingsUpdate, type AiSettings } from "@/lib/ai-generation-core";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

export function AiSettingsForm({ settings }: { settings: AiSettings }) {
  const t = interfaceText(useInterfaceLanguage());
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
    <form className="ai-settings-form" onSubmit={submit}>
      <label className="ai-settings-toggle">
        <input type="checkbox" checked={enabled} disabled={pending}
          onChange={(event) => { setEnabled(event.currentTarget.checked); setSaved(false); }} />
        {t("AI-assistent inschakelen voor leraren", "Öğretmenler için yapay zekâ asistanını etkinleştir")}
      </label>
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
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {saved ? <p role="status">{t("Instellingen opgeslagen.", "Ayarlar kaydedildi.")}</p> : null}
      <div>
        <button type="submit" className="primary-action" disabled={pending}>
          {pending ? t("Opslaan…", "Kaydediliyor…") : t("Opslaan", "Kaydet")}
        </button>
      </div>
    </form>
  );
}
