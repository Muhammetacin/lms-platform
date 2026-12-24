"use client";

import { useState } from "react";
import { initialsFor, KStatusText } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { emptyMarks, pupils, statuses, statusLook, statusName, type Mark } from "./class";
import { DayTile, PhoneHeader } from "./phone-parts";

/** Zelfde opbouw en klassen als de aanwezigheidslade van het klasboek (src/components/classbook-board.tsx). */
export function AttendanceForm({ marks, language, onChange, onSave }: { marks: Mark[]; language: InterfaceLanguage; onChange(marks: Mark[]): void; onSave(): void }) {
  const t = interfaceText(language);
  const [error, setError] = useState(false);
  const filled = marks.filter((mark) => mark.status).length;

  function change(index: number, next: Partial<Mark>) {
    setError(false);
    onChange(marks.map((mark, item) => (item === index ? { ...mark, ...next } : mark)));
  }

  function save() {
    if (filled === 0) setError(true);
    else onSave();
  }

  return (
    <div className="course-builder-dialog course-builder-dialog--drawer">
      <div className="course-builder-dialog__header">
        <div><h3 className="as-h2">{t("Aanwezigheid opnemen", "Yoklama al")}</h3><p>{t("Groep 3-4 · Zaterdag 19 december · Soera An-Nas", "Grup 3-4 · 19 Aralık Cumartesi · Nas suresi")}</p></div>
      </div>
      <div className="course-builder-dialog__body">
        <div className="course-form classbook-attendance">
          <div className="classbook-attendance-summary">
            <div>
              <p className="classbook-attendance-filled" aria-live="polite">{t(`${filled} van ${marks.length} ingevuld`, `${marks.length} öğrenciden ${filled} tanesi dolduruldu`)}</p>
              <p className="classbook-muted">{t("Vult alleen leerlingen zonder keuze in.", "Yalnızca seçimi olmayan öğrencileri doldurur.")}</p>
            </div>
            <button className="secondary-action ui-action-with-icon" type="button" disabled={filled === marks.length}
              onClick={() => { setError(false); onChange(marks.map((mark) => (mark.status ? mark : { ...mark, status: "PRESENT" }))); }}>
              <UiIcon name="checkCircle" />{t("Iedereen aanwezig", "Herkes derste")}
            </button>
          </div>
          <ul className="classbook-attendance-list">
            {pupils.map((name, index) => {
              const { status, note } = marks[index]!;
              return (
                <li className="classbook-attendance-row" key={name}>
                  <fieldset>
                    <legend>
                      <span className="classbook-avatar" aria-hidden="true">{initialsFor(name)}</span>
                      <span className="classbook-attendance-name">{name}</span>
                      {status ? null : <span className="classbook-attendance-open"><UiIcon name="clock" />{t("Nog geen keuze", "Henüz seçim yok")}</span>}
                    </legend>
                    <div className="classbook-status-choice">
                      {statuses.map((value) => (
                        <label data-status={value} key={value}>
                          <input type="radio" name={`attendance-${index}`} value={value} checked={status === value} onChange={() => change(index, { status: value })} />
                          <UiIcon name={statusLook[value].icon} /><span>{statusName(value, t)}</span>
                        </label>
                      ))}
                    </div>
                    {status && status !== "PRESENT" ? (
                      <label className="classbook-note">
                        <span className="classbook-note-label">{t("Opmerking (zichtbaar voor ouders)", "Not (veliler görür)")}</span>
                        <input value={note} maxLength={200} aria-label={t(`Opmerking voor ${name}`, `${name} için not`)} onChange={(event) => change(index, { note: event.target.value })} />
                        <span className="classbook-note-count">{t(`${note.length} van 200 tekens`, `200 karakterden ${note.length}`)}</span>
                      </label>
                    ) : null}
                  </fieldset>
                </li>
              );
            })}
          </ul>
          {error ? <p role="alert" className="field-error">{t("Kies voor minstens één leerling een stand.", "En az bir öğrenci için bir durum seçin.")}</p> : null}
          <div className="form-actions classbook-attendance-actions">
            <button className="secondary-action" type="button" onClick={() => { setError(false); onChange(emptyMarks()); }}>{t("Opnieuw beginnen", "Baştan başla")}</button>
            <button className="primary-action ui-action-with-icon" type="button" onClick={save}><UiIcon name="check" />{t("Aanwezigheid opslaan", "Yoklamayı kaydet")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AttendanceSaved({ marks, language, onEdit, onShowParent }: { marks: Mark[]; language: InterfaceLanguage; onEdit(): void; onShowParent(): void }) {
  const t = interfaceText(language);
  const open = marks.filter((mark) => !mark.status).length;
  const counts = statuses.map((status) => ({ status, count: marks.filter((mark) => mark.status === status).length })).filter(({ count }) => count > 0);
  return (
    <div className="admin-main">
      <div className="admin-page classbook-page">
        <PhoneHeader eyebrow={t("Lesgeven", "Ders verme")} title={t("Klasboek", "Sınıf defteri")} description={t("Groep 3-4 · 6 leerlingen", "Grup 3-4 · 6 öğrenci")} />
        <section className="classbook-today">
          <DayTile weekday={t("za", "Cmt")} day={19} />
          <div className="classbook-today-text"><p className="classbook-today-eyebrow">{t("Aanwezigheid opgeslagen", "Yoklama kaydedildi")}</p><h4 className="l-ph2">{t("Soera An-Nas", "Nas suresi")}</h4></div>
          <ul className="l-sum" role="status">
            {counts.map(({ status, count }) => (
              <li key={status}><KStatusText status={statusLook[status].kind} icon={statusLook[status].icon}>{`${statusName(status, t)}: ${count}`}</KStatusText></li>
            ))}
            {open > 0 ? <li><KStatusText status="waiting">{`${t("Nog geen keuze", "Henüz seçim yok")}: ${open}`}</KStatusText></li> : null}
          </ul>
          <div className="l-stack">
            <button type="button" className="primary-action ui-action-with-icon" onClick={onShowParent}><UiIcon name="view" />{t("Bekijk wat de ouder ziet", "Velinin gördüğüne bakın")}</button>
            <button type="button" className="secondary-action ui-action-with-icon" onClick={onEdit}><UiIcon name="pencil" />{t("Aanwezigheid aanpassen", "Yoklamayı değiştir")}</button>
          </div>
        </section>
      </div>
    </div>
  );
}
