"use client";

import { useState } from "react";
import { LanguageFlag } from "@/components/interface-language";
import { KIconTile, KStatusText } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { languages, type Translate } from "../../language";
import { parentOf, statusLook, statusName, type Mark } from "./class";
import { DayTile, PhoneHeader } from "./phone-parts";

/**
 * Het weekoverzicht zoals een ouder het ziet; de ouder kiest een eigen taal (p), los van de website (t).
 * Wat de school zelf typt (klas, les, huiswerk) wisselt niet mee met de ouder, net als in de app.
 */
export function ParentScreen({ mark, t }: { mark?: Mark; t: Translate }) {
  const [language, setLanguage] = useState<InterfaceLanguage>("tr");
  const p = interfaceText(language);
  const status = mark?.status ?? "PRESENT";
  const note = status === "PRESENT" ? "" : (mark?.note ?? "").trim();
  return (
    <div className="learner-main">
      <div className="learner-classbook">
        <div className="user-menu-options user-menu-languages" role="group" aria-label={t("Taal van de ouder", "Velinin dili")}>
          {languages.map((value) => (
            <button type="button" lang={value} key={value} aria-pressed={language === value} onClick={() => setLanguage(value)}>
              <LanguageFlag language={value} />{value === "nl" ? "Nederlands" : "Türkçe"}
            </button>
          ))}
        </div>
        <div lang={language}>
          <PhoneHeader eyebrow={p("Mijn klas", "Sınıfım")} title={p("Klasboek", "Sınıf defteri")} description={`${parentOf} · ${t("Groep 3-4", "Grup 3-4")}`} />
          <div className="classbook-layout">
            <section className="classbook-main">
              <section className="classbook-homework-card">
                <KIconTile icon="book" tone="accent" size={40} />
                <div className="classbook-homework-body">
                  <h4 className="as-h2">{p("Huiswerk", "Ödev")}</h4>
                  <p className="classbook-homework-text" lang={t("nl", "tr")}>{t("An-Nas helemaal uit het hoofd leren.", "Nas suresini tamamen ezberle.")}</p>
                  <p className="classbook-homework-meta">{p("Bij de les van zaterdag 19 december", "19 Aralık Cumartesi dersinde verildi")}</p>
                </div>
              </section>
              <section className="classbook-week-card">
                <h4 className="as-h2">{p("Lessen deze week", "Bu haftanın dersleri")}</h4>
                <ol className="classbook-timeline">
                  <li className="classbook-timeline-item">
                    <DayTile weekday={p("za", "Cmt")} day={19} />
                    <article className="classbook-lesson">
                      <header className="classbook-lesson-head"><div><h5 className="as-h3" lang={t("nl", "tr")}>{t("Soera An-Nas · Nas suresi", "Nas suresi")}</h5><p className="classbook-lesson-when">{p("Zaterdag 19 december · 10:00", "19 Aralık Cumartesi · 10:00")}</p></div></header>
                      <p className="l-status"><KStatusText status={statusLook[status].kind} icon={statusLook[status].icon}>{statusName(status, p)}</KStatusText></p>
                      {note ? (
                        <div className="classbook-teacher-note">
                          <span className="classbook-avatar" aria-hidden="true"><UiIcon name="person" /></span>
                          <div><p className="classbook-teacher-note-label">{p("Notitie van de leraar", "Öğretmenin notu")}</p><p>{note}</p></div>
                        </div>
                      ) : null}
                    </article>
                  </li>
                </ol>
              </section>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
