"use client";

import { useState, type FormEvent } from "react";
import type { CourseAwardKind } from "@/generated/prisma/enums";
import { awardLabels } from "@/lib/course-award-core";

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
        <form onSubmit={save}>
          <div className="form-field">
            <label htmlFor="course-award-kind">Bewijs bij afronding</label>
            <select id="course-award-kind" value={kind ?? ""} disabled={pending} onChange={(event) => {
              const value = event.currentTarget.value;
              setKind(value === "BADGE" || value === "CERTIFICATE" ? value : null);
              setSaved(false);
            }}>
              <option value="">Geen bewijs</option>
              <option value="BADGE">Badge</option>
              <option value="CERTIFICATE">Certificaat</option>
            </select>
          </div>
          <button className="secondary-action" type="submit" disabled={pending || kind === savedKind}>Cursusbewijs opslaan</button>
          {saved ? <p role="status">Cursusbewijs opgeslagen.</p> : null}
          {error ? <p className="error-message" role="alert">{error}</p> : null}
        </form>
      ) : initialKind ? <p>{awardLabels[initialKind]} bij afronding</p> : null}
    </section>
  );
}
