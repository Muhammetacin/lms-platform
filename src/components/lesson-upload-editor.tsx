"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { lessonFilePath, lessonFileRules, type LessonUploadInfo, type UploadLessonType } from "@/lib/lesson-upload-core";
import { LessonUploadView } from "./lesson-upload-view";

export function LessonUploadEditor({ courseId, lessonId, type, upload, editable }: {
  courseId: string;
  lessonId: string;
  type: UploadLessonType;
  upload?: LessonUploadInfo;
  editable: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const rules = lessonFileRules[type];
  const uploadId = `file-${lessonId}`;

  async function save(method: "PUT" | "DELETE", file?: File, alt?: string) {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    setStatus("");
    setError("");
    const source = lessonFilePath(courseId, lessonId);
    const target = file ? `${source}?${new URLSearchParams({ name: file.name, alt: alt ?? "" })}` : source;
    try {
      const response = await fetch(target, {
        method,
        headers: { "Content-Type": file ? "application/octet-stream" : "application/json" },
        body: file,
      });
      if (!response.ok) {
        const errors: Record<number, string> = {
          400: "Controleer de bestandsnaam en de alternatieve tekst.",
          409: "Zet de cursus offline en open de les opnieuw om het bestand te wijzigen.",
          413: `Kies een bestand van maximaal ${rules.limitMB} MB.`,
          415: "Dit bestand komt niet overeen met een toegestaan formaat voor deze les.",
        };
        setError(errors[response.status] ?? "Het lesbestand kon niet worden bijgewerkt.");
        return false;
      }
      setStatus(method === "PUT" ? "Lesbestand opgeslagen." : "Lesbestand verwijderd.");
      router.refresh();
      return true;
    } catch {
      setError("Het lesbestand kon niet worden bijgewerkt.");
      return false;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || !file.size) return;
    if (file.size > rules.limitMB * 1024 * 1024) {
      setError(`Kies een bestand van maximaal ${rules.limitMB} MB.`);
      return;
    }
    if (await save("PUT", file, String(data.get("alt") ?? ""))) form.reset();
  }

  return (
    <div className="lesson-upload-editor">
      {upload ? <LessonUploadView courseId={courseId} lessonId={lessonId} upload={upload} /> : null}
      {editable ? <details>
        <summary>{upload ? "Lesbestand beheren" : "Lesbestand uploaden"}</summary>
        <form className="lesson-content-form" onSubmit={submit} aria-busy={pending}>
          <div className="form-field">
            <label htmlFor={uploadId}>Bestand</label>
            <input id={uploadId} name="file" type="file" accept={rules.extensions} disabled={pending} required />
            <p className="form-hint">{rules.extensions.replaceAll(".", "").replaceAll(",", ", ").toUpperCase()} · maximaal {rules.limitMB} MB</p>
          </div>
          {type === "IMAGE" ? <div className="form-field">
            <label htmlFor={`${uploadId}-alt`}>Alternatieve tekst</label>
            <input id={`${uploadId}-alt`} name="alt" defaultValue={upload?.altText ?? ""} maxLength={240} required disabled={pending} />
          </div> : null}
          <div className="form-actions">
            <button type="submit" className="primary-action" disabled={pending}>{upload ? "Bestand vervangen" : "Bestand uploaden"}</button>
            {upload ? <button type="button" className="secondary-action" disabled={pending} onClick={() => void save("DELETE")}>Bestand verwijderen</button> : null}
          </div>
        </form>
      </details> : null}
      <p role="status">{pending ? "Lesbestand bijwerken…" : status}</p>
      {error ? <p role="alert" className="error-message">{error}</p> : null}
    </div>
  );
}
