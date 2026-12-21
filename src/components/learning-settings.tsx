"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveClassPlayfulness, saveLeaderboardSetting, saveOwnPlayfulness, type LearningSettingsResult } from "@/app/learning-settings-actions";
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

/** v1.4.10: op de pagina Klassen kiest de school het scorebord (aan/uit) en de speelsheid per klas. */
export function SchoolLearningSettings({ leaderboardEnabled, classes }: { leaderboardEnabled: boolean; classes: Array<{ id: string; name: string; playfulness: Playfulness }> }) {
  const { pending, notice, save, t } = useSave();
  return (
    <section className="learning-settings" aria-labelledby="learning-settings-title">
      <h2 id="learning-settings-title">{t("Scorebord en viering", "Liderlik tablosu ve kutlama")}</h2>
      <div className="learning-settings-row">
        <div>
          <p className="learning-settings-label" id="leaderboard-label">{t("Scorebord voor leerlingen", "Öğrenciler için liderlik tablosu")}</p>
          <p className="learning-settings-help">{t("Leerlingen zien alleen hun eigen klas. Staat het uit, dan verdwijnt het scorebord voor de hele school.", "Öğrenciler yalnızca kendi sınıflarını görür. Kapalıysa liderlik tablosu tüm okul için kaybolur.")}</p>
        </div>
        <button type="button" role="switch" aria-checked={leaderboardEnabled} aria-labelledby="leaderboard-label" className="learning-settings-switch"
          disabled={pending} onClick={() => save("leaderboard", saveLeaderboardSetting, { enabled: String(!leaderboardEnabled) })}>
          <span aria-hidden="true" className="learning-settings-switch-track"><span /></span>
          <span>{leaderboardEnabled ? t("Aan", "Açık") : t("Uit", "Kapalı")}</span>
        </button>
      </div>
      <Notice notice={notice} id="leaderboard" />
      {classes.length > 0 ? (
        <div className="learning-settings-classes">
          <p className="learning-settings-label">{t("Viering bij een beloning, per klas", "Ödülde kutlama, sınıf başına")}</p>
          <p className="learning-settings-help">{t("Rustig: geen viering. Feest: een korte viering als een leerling iets behaalt. Een leerling kan dit zelf nog wisselen.", "Sakin: kutlama yok. Şenlik: öğrenci bir şey kazanınca kısa bir kutlama. Öğrenci bunu kendisi değiştirebilir.")}</p>
          <ul>
            {classes.map((klas) => (
              <li key={klas.id}>
                <label>
                  <span>{klas.name}</span>
                  <select value={klas.playfulness} disabled={pending}
                    onChange={(event) => save(`class-${klas.id}`, saveClassPlayfulness, { teamId: klas.id, playfulness: event.currentTarget.value })}>
                    <option value="CALM">{t("Rustig", "Sakin")}</option>
                    <option value="FESTIVE">{t("Feest", "Şenlik")}</option>
                  </select>
                </label>
                <Notice notice={notice} id={`class-${klas.id}`} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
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
