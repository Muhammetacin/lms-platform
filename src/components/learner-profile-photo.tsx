"use client";

import { UiIcon } from "@/components/ui-icon";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LearnerAvatar } from "./learner-award-card";

export function LearnerProfilePhoto({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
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

  return (
    <section className="learner-profile-section" aria-labelledby="learner-photo-heading">
      <h2 id="learner-photo-heading">{t("Profielfoto", "Profil fotoğrafı")}</h2>
      <p>{t("Collega’s zien deze foto bij je gedeelde prestaties.", "İş arkadaşlarınız bu fotoğrafı paylaştığınız başarıların yanında görür.")}</p>
      <form className="learner-photo-form" onSubmit={upload} aria-busy={pending}>
        <LearnerAvatar name={name} photoUrl={photoUrl ? `${photoUrl}&v=${revision}` : undefined} />
        <div className="learner-photo-picker">
          <input id="learner-profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"
            aria-describedby="learner-selected-photo" disabled={pending}
            onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? "")} />
          <label className="secondary-action ui-action-with-icon" htmlFor="learner-profile-photo">
            <UiIcon name="upload" />{t("Kies een foto", "Bir fotoğraf seçin")}
          </label>
          <span id="learner-selected-photo" aria-live="polite">
            {fileName || t("Geen foto gekozen", "Fotoğraf seçilmedi")}
          </span>
        </div>
        <button type="submit" className="secondary-action" disabled={pending || !fileName}>{t("Foto opslaan", "Fotoğrafı kaydet")}</button>
        {photoUrl ? <button type="button" className="secondary-action" onClick={() => void save("DELETE")} disabled={pending}>{t("Foto verwijderen", "Fotoğrafı kaldır")}</button> : null}
      </form>
      <p role="status">{pending ? t("Profielfoto bijwerken…", "Profil fotoğrafı güncelleniyor…") : status}</p>
      {error ? <p role="alert" className="error-message">{error}</p> : null}
    </section>
  );
}
