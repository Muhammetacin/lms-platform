"use client";

import { CourseBuilderDialog } from "@/components/course-builder-dialog";
import { UiIcon } from "@/components/ui-icon";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { LearnerAvatar } from "./learner-award-card";

/** v1.4.15 (#212): in de kop van het profiel; `children` (naam en klas) staan tussen de foto en de knop. */
export function LearnerProfilePhoto({ name, photoUrl, children }: { name: string; photoUrl?: string; children?: ReactNode }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [fileName, setFileName] = useState("");

  async function save(method: "PUT" | "DELETE", file?: File) {
    setPending(true);
    setError("");
    setStatus("");
    try {
      const response = await tenantFetch("/api/learn/profile/photo", {
        method,
        headers: { "Content-Type": file?.type || "application/json" },
        body: file,
      });
      if (!response.ok) {
        setError(response.status === 413 ? t("Kies een foto van maximaal 2 MB.", "En fazla 2 MB boyutunda bir fotoğraf seçin.")
          : response.status === 415 ? t("Kies een geldige JPG-, PNG- of WebP-foto.", "Geçerli bir JPG, PNG veya WebP fotoğrafı seçin.")
          : t("De profielfoto kon niet worden bijgewerkt.", "Profil fotoğrafı güncellenemedi."));
        return false;
      }
      setRemoved(method === "DELETE");
      setRevision((current) => current + 1);
      setStatus(method === "DELETE" ? t("Profielfoto verwijderd.", "Profil fotoğrafı kaldırıldı.") : t("Profielfoto opgeslagen.", "Profil fotoğrafı kaydedildi."));
      router.refresh();
      return true;
    } catch {
      setError(t("De profielfoto kon niet worden bijgewerkt.", "Profil fotoğrafı güncellenemedi."));
      return false;
    } finally {
      setPending(false);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("photo");
    if (!(file instanceof File) || !file.size) return;
    if (file.size > 2 * 1024 * 1024) {
      setError(t("Kies een foto van maximaal 2 MB.", "En fazla 2 MB boyutunda bir fotoğraf seçin."));
      return;
    }
    if (await save("PUT", file)) {
      form.reset();
      setFileName("");
    }
  }

  const avatar = <LearnerAvatar name={name} photoUrl={photoUrl && !removed ? `${photoUrl}&v=${revision}` : undefined} />;

  function close() {
    setOpen(false);
    setFileName("");
    setStatus("");
    setError("");
  }

  return (
    <div className="learner-photo-summary">
      {avatar}
      <div className="learner-photo-text">
        {children}
        <button className="secondary-action ui-action-with-icon" type="button" onClick={() => setOpen(true)}>
          <UiIcon name="person" />{t("Profielfoto", "Profil fotoğrafı")}
        </button>
      </div>
      <CourseBuilderDialog open={open} pending={pending} title={t("Profielfoto", "Profil fotoğrafı")} onClose={close}>
        <form className="learner-photo-form" onSubmit={upload} aria-busy={pending}>
          {avatar}
          <div className="learner-photo-picker">
            <input id="learner-profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"
              aria-describedby="learner-selected-photo" disabled={pending}
              onChange={(event) => {
                setFileName(event.currentTarget.files?.[0]?.name ?? "");
                setStatus("");
                setError("");
              }} />
            <label className="secondary-action ui-action-with-icon" htmlFor="learner-profile-photo">
              <UiIcon name="upload" />{t("Kies een foto", "Fotoğraf seç")}
            </label>
            <span id="learner-selected-photo" aria-live="polite">
              {fileName || t("JPG, PNG of WebP, maximaal 2 MB", "JPG, PNG veya WebP, en fazla 2 MB")}
            </span>
          </div>
          <div className="learner-photo-actions">
            <button type="submit" className="primary-action" disabled={pending || !fileName}>
              {t("Foto opslaan", "Fotoğrafı kaydet")}
            </button>
            {photoUrl && !removed ? (
              <button type="button" className="secondary-action ui-action-with-icon" onClick={() => void save("DELETE")} disabled={pending}>
                <UiIcon name="trash" />{t("Foto verwijderen", "Fotoğrafı kaldır")}
              </button>
            ) : null}
          </div>
          <div className="learner-photo-feedback" role="status">
            {pending ? t("Profielfoto bijwerken…", "Profil fotoğrafı güncelleniyor…") : status}
          </div>
          {error ? <p role="alert" className="error-message">{error}</p> : null}
        </form>
      </CourseBuilderDialog>
    </div>
  );
}
