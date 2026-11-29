"use client";

import { useState, type FormEvent } from "react";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import { awardLabels } from "@/lib/course-award-core";
import { CourseBuilderSelect } from "./course-builder-select";

const awardOptions = [
  { value: "", label: "Geen bewijs" },
  { value: "BADGE", label: awardLabels.BADGE },
  { value: "CERTIFICATE", label: awardLabels.CERTIFICATE },
] satisfies { value: CourseAwardKind | ""; label: string }[];

export function CourseAwardControl({ courseId, initialKind, editable }: {
  courseId: string;
  initialKind: CourseAwardKind | null;
  editable: boolean;
}) {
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
      const response = await fetch(`/api/organizations/courses/${courseId}/award`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ awardKind: kind }),
      });
      if (response.ok) {
        setSavedKind(kind);
        setSaved(true);
      } else if (response.status === 409) {
        setError("Deze instelling is vergrendeld na publicatie.");
      } else {
        setError("De instelling kon niet worden opgeslagen.");
      }
    } catch {
      setError("De server is niet bereikbaar. Probeer opnieuw.");
    } finally {
      setPending(false);
    }
  }

  if (!editable && !initialKind) return null;
  return (
    <section className="course-description-panel" aria-labelledby="course-award-settings" lang="nl">
      <h2 id="course-award-settings">Cursusbewijs</h2>
      {editable ? (
        <form className="course-form course-award-form" aria-busy={pending} onSubmit={save}>
          <div className="form-field">
            <label id="course-award-kind-label" htmlFor="course-award-kind">Bewijs bij afronding</label>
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
              {pending ? "Opslaan…" : "Cursusbewijs opslaan"}
            </button>
          </div>
          {saved ? <p className="success-message" role="status">Cursusbewijs opgeslagen.</p> : null}
          {error ? <p className="error-message" role="alert">{error}</p> : null}
        </form>
      ) : initialKind ? <p>{awardLabels[initialKind]} bij afronding</p> : null}
    </section>
  );
}
