"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useState, type FormEvent } from "react";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import { courseAwardLabel } from "@/lib/course-award-core";
import { CourseBuilderSelect } from "./course-builder-select";

export function CourseAwardControl({ courseId, initialKind, editable }: {
  courseId: string;
  initialKind: CourseAwardKind | null;
  editable: boolean;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const awardOptions = [
    { value: "", label: t("Geen bewijs", "Belge yok") },
    { value: "BADGE", label: courseAwardLabel("BADGE", language) },
    { value: "CERTIFICATE", label: courseAwardLabel("CERTIFICATE", language) },
  ] satisfies { value: CourseAwardKind | ""; label: string }[];
  const [savedKind, setSavedKind] = useState(initialKind);
  const [kind, setKind] = useState(initialKind);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || kind === savedKind) return;
    setPending(true);
    setError("");
    setSaved(false);
    try {
      const response = await tenantFetch(`/api/organizations/courses/${courseId}/award`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ awardKind: kind }),
      });
      if (response.ok) {
        setSavedKind(kind);
        setSaved(true);
      } else if (response.status === 409) {
        setError(t("Deze instelling is vergrendeld na publicatie.", "Bu ayar yayımlamadan sonra kilitlenir."));
      } else {
        setError(t("De instelling kon niet worden opgeslagen.", "Ayar kaydedilemedi."));
      }
    } catch {
      setError(t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  if (!editable && !initialKind) return null;
  return (
    <section className="course-description-panel" aria-labelledby="course-award-settings">
      <h2 id="course-award-settings">{t("Cursusbewijs", "Kurs belgesi")}</h2>
      {editable ? (
        <form className="course-form course-award-form" aria-busy={pending} onSubmit={save}>
          <div className="form-field">
            <label id="course-award-kind-label" htmlFor="course-award-kind">{t("Bewijs bij afronding", "Tamamlama belgesi")}</label>
            <CourseBuilderSelect
              id="course-award-kind"
              labelId="course-award-kind-label"
              name="awardKind"
              value={kind ?? ""}
              options={awardOptions}
              disabled={pending}
              onValueChange={(value) => {
                setKind(value || null);
                setSaved(false);
                setError("");
              }}
            />
          </div>
          <div className="form-actions">
            <button className="primary-action" type="submit" disabled={pending || kind === savedKind}>
              {pending ? t("Opslaan…", "Kaydediliyor…") : t("Cursusbewijs opslaan", "Kurs belgesini kaydet")}
            </button>
          </div>
          {saved ? <p className="success-message" role="status">{t("Cursusbewijs opgeslagen.", "Kurs belgesi kaydedildi.")}</p> : null}
          {error ? <p className="error-message" role="alert">{error}</p> : null}
        </form>
      ) : initialKind ? <p>{courseAwardLabel(initialKind, language)} {t("bij afronding", "kurs tamamlandığında")}</p> : null}
    </section>
  );
}
