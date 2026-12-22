"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveLeaderboardSetting, saveOwnPlayfulness, saveOwnRewardsShared, type LearningSettingsResult } from "@/app/learning-settings-actions";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import type { Playfulness } from "@/lib/playfulness-core";

type Text = ReturnType<typeof interfaceText>;

function resultMessage(result: LearningSettingsResult, t: Text) {
  if (result === "saved" || result === "unchanged") return { ok: true, text: t("Opgeslagen.", "Kaydedildi.") };
  if (result === "forbidden") return { ok: false, text: t("Je hebt geen toegang tot deze actie.", "Bu işlemi yapma yetkiniz yok.") };
  if (result === "invalid") return { ok: false, text: t("Deze keuze kon niet worden opgeslagen.", "Bu seçim kaydedilemedi.") };
  return { ok: false, text: t("De wijziging kon niet worden opgeslagen. Probeer opnieuw.", "Değişiklik kaydedilemedi. Tekrar deneyin.") };
}

function useSave() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ key: string; ok: boolean; text: string } | null>(null);
  const t = interfaceText(useInterfaceLanguage());
  function save(key: string, action: (form: FormData) => Promise<LearningSettingsResult>, values: Record<string, string>) {
    const form = new FormData();
    for (const [name, value] of Object.entries(values)) form.set(name, value);
    start(async () => {
      try {
        const result = await action(form);
        if (result === "unauthenticated") { router.replace("/login"); return; }
        setNotice({ key, ...resultMessage(result, t) });
        if (result === "saved") router.refresh();
      } catch {
        setNotice({ key, ok: false, text: t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin.") });
      }
    });
  }
  return { pending, notice, save, t };
}

function Notice({ notice, id }: { notice: { key: string; ok: boolean; text: string } | null; id: string }) {
  if (!notice || notice.key !== id) return null;
  return <p className={notice.ok ? "learning-settings-notice" : "error-message"} role={notice.ok ? "status" : "alert"}>{notice.text}</p>;
}

/**
 * v1.4.10: op de pagina Klassen zet de school het scorebord voor de hele school aan of uit.
 * Sinds v1.4.21 kiest de school de viering en het scorebord per klas op het klasdetail.
 */
export function SchoolLearningSettings({ leaderboardEnabled }: { leaderboardEnabled: boolean }) {
  const { pending, notice, save, t } = useSave();
  return (
    <section className="learning-settings k-card" aria-labelledby="learning-settings-title">
      <h2 id="learning-settings-title">{t("Scorebord voor de hele school", "Tüm okul için liderlik tablosu")}</h2>
      <div className="learning-settings-row">
        <div>
          <p className="learning-settings-label" id="leaderboard-label">{t("Scorebord voor leerlingen", "Öğrenciler için liderlik tablosu")}</p>
          <p className="learning-settings-help">{t("Leerlingen zien alleen hun eigen klas. Staat het uit, dan verdwijnt het scorebord voor de hele school. Per klas zet je het aan of uit bij de klas zelf.", "Öğrenciler yalnızca kendi sınıflarını görür. Kapalıysa liderlik tablosu tüm okul için kaybolur. Sınıf başına açıp kapatmak için sınıfın kendisine gidin.")}</p>
        </div>
        <button type="button" role="switch" aria-checked={leaderboardEnabled} aria-labelledby="leaderboard-label" className="learning-settings-switch"
          disabled={pending} onClick={() => save("leaderboard", saveLeaderboardSetting, { enabled: String(!leaderboardEnabled) })}>
          <span aria-hidden="true" className="learning-settings-switch-track"><span /></span>
          <span>{leaderboardEnabled ? t("Aan", "Açık") : t("Uit", "Kapalı")}</span>
        </button>
      </div>
      <Notice notice={notice} id="leaderboard" />
    </section>
  );
}

/** v1.4.10: de leerling kiest zelf rustig of feest, of volgt de klas. */
export function OwnPlayfulnessSetting({ choice, classDefault }: { choice: Playfulness | null; classDefault: Playfulness }) {
  const { pending, notice, save, t } = useSave();
  const name = (value: Playfulness) => value === "FESTIVE" ? t("Feest", "Şenlik") : t("Rustig", "Sakin");
  const options = [
    ["CLASS", t(`Zoals mijn klas (${name(classDefault).toLowerCase()})`, `Sınıfım gibi (${name(classDefault).toLowerCase()})`)],
    ["CALM", t("Rustig: geen viering", "Sakin: kutlama yok")],
    ["FESTIVE", t("Feest: korte viering bij een beloning", "Şenlik: ödülde kısa kutlama")],
  ] as const;
  const current = choice ?? "CLASS";
  return (
    <section className="learning-settings" aria-labelledby="own-playfulness-title">
      <h2 id="own-playfulness-title">{t("Viering bij een beloning", "Ödülde kutlama")}</h2>
      <fieldset className="learning-settings-options" disabled={pending}>
        <legend className="k-visually-hidden">{t("Viering bij een beloning", "Ödülde kutlama")}</legend>
        {options.map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="playfulness" value={value} checked={current === value}
              onChange={() => save("own", saveOwnPlayfulness, { playfulness: value })} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <Notice notice={notice} id="own" />
    </section>
  );
}

/** LMS-186 (#265): de leerling kiest zelf of klasgenoten zijn beloningen zien; standaard uit. */
export function OwnRewardsSharedSetting({ shared }: { shared: boolean }) {
  const { pending, notice, save, t } = useSave();
  return (
    <section className="learning-settings" aria-labelledby="own-rewards-shared-title">
      <h2 id="own-rewards-shared-title">{t("Wat ziet mijn klas?", "Sınıfım neyi görüyor?")}</h2>
      <div className="learning-settings-row">
        <div>
          <p className="learning-settings-label" id="rewards-shared-label">{t("Mijn beloningen tonen aan mijn klas", "Ödüllerimi sınıfıma göster")}</p>
          <p className="learning-settings-help">{t("Klasgenoten zien dan je trofeeën, badges en certificaten. Staat het uit, dan zien ze alleen je naam, je klas en je level. Wat je leraar bij een badge schrijft, zien ze nooit.",
            "Sınıf arkadaşların kupalarını, rozetlerini ve sertifikalarını görür. Kapalıysa yalnızca adını, sınıfını ve seviyeni görürler. Öğretmeninin rozete yazdığı notu asla görmezler.")}</p>
        </div>
        <button type="button" role="switch" aria-checked={shared} aria-labelledby="rewards-shared-label" className="learning-settings-switch"
          disabled={pending} onClick={() => save("rewards", saveOwnRewardsShared, { shared: String(!shared) })}>
          <span aria-hidden="true" className="learning-settings-switch-track"><span /></span>
          <span>{shared ? t("Aan", "Açık") : t("Uit", "Kapalı")}</span>
        </button>
      </div>
      <Notice notice={notice} id="rewards" />
    </section>
  );
}
