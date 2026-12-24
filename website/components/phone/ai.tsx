"use client";

import { useState } from "react";
import { KChip } from "@/components/kademe-ui";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import type { Translate } from "../../language";
import { PhoneHeader } from "./phone-parts";

export function AiScreen({ t }: { t: Translate }) {
  const [selected, setSelected] = useState(0);
  const kinds: Array<{ name: string; icon: UiIconName; title: string; text: string }> = [
    { name: t("Quiz", "Test"), icon: "quiz", title: t("Welk seizoen komt na de winter?", "Kıştan sonra hangi mevsim gelir?"), text: t("A. Herfst\nB. Lente (goed antwoord)\nC. Zomer", "A. Sonbahar\nB. İlkbahar (doğru cevap)\nC. Yaz") },
    { name: t("Opdracht", "Ödev"), icon: "pencil", title: t("Mijn lievelingsseizoen", "En sevdiğim mevsim"), text: t("Teken je lievelingsseizoen en schrijf er drie zinnen bij. Vertel waarom je het kiest.", "En sevdiğin mevsimi çiz ve üç cümle yaz. Neden seçtiğini anlat.") },
    { name: t("Toets of examen", "Yazılı veya sınav"), icon: "award", title: t("Toets over de seizoenen", "Mevsimler yazılısı"), text: t("10 vragen uit deze les, met een slaaggrens van 70%.", "Bu dersten 10 soru, geçme sınırı %70.") },
    { name: t("Kruiswoord", "Bulmaca"), icon: "puzzle", title: t("Woorden met omschrijving", "Açıklamalı kelimeler"), text: t("LENTE: dan gaan de bloemen bloeien.\nHERFST: dan vallen de blaadjes.\nSNEEUW: wit en koud.", "İLKBAHAR: çiçekler açar.\nSONBAHAR: yapraklar dökülür.\nKAR: beyaz ve soğuk.") },
    { name: t("Cursusopzet", "Kurs taslağı"), icon: "layers", title: t("Het weer en de seizoenen", "Hava ve mevsimler"), text: t("Module 1: Lente en zomer\nModule 2: Herfst en winter\nModule 3: Het weer van vandaag", "Modül 1: İlkbahar ve yaz\nModül 2: Sonbahar ve kış\nModül 3: Bugünkü hava") },
  ];
  const kind = kinds[selected]!;
  return (
    <div className="admin-main">
      <div className="admin-page k-admin-page ai-settings-page ai-workplace">
        <PhoneHeader eyebrow={t("Lesgeven", "Ders verme")} title={t("AI-assistent", "Yapay zekâ asistanı")} description={t("Uit de les: De vier seizoenen", "Dersten: Dört mevsim")} />
        <div className="ai-workplace-make">
          <fieldset className="ai-workplace-kinds">
            <legend><span className="as-h2">{t("Wat wil je maken?", "Ne oluşturmak istiyorsun?")}</span></legend>
            <div className="ai-workplace-tiles">
              {kinds.map((item, index) => (
                <label className="ai-workplace-tile" data-selected={index === selected || undefined} key={item.icon}>
                  <input type="radio" name="ai-kind" checked={index === selected} onChange={() => setSelected(index)} />
                  <UiIcon name={item.icon} /><span className="ai-workplace-tile-title">{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="k-card" aria-live="polite">
            <p className="l-chipline"><KChip icon="sparkle" tone="accent">{t("Voorstel van de AI", "Yapay zekânın önerisi")}</KChip></p>
            <h4 className="l-ph2">{kind.title}</h4>
            <p className="l-pre">{kind.text}</p>
          </div>
          <p className="k-note" data-tone="info"><UiIcon name="info" /><span>{t("De leraar past het voorstel aan, gebruikt het of gooit het weg.", "Öğretmen öneriyi değiştirir, kullanır veya siler.")}</span></p>
        </div>
      </div>
    </div>
  );
}
