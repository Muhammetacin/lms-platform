"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LearnerAvatar } from "./learner-award-card";

export function LearnerProfilePhoto({ name, photoUrl }: { name: string; photoUrl?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  async function save(method: "PUT" | "DELETE", file?: File) {
    setPending(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch("/api/learn/profile/photo", {
        method,
        headers: { "Content-Type": file?.type || "application/json" },
        body: file,
      });
      if (!response.ok) {
        setError(response.status === 413 ? "Kies een foto van maximaal 2 MB."
          : response.status === 415 ? "Kies een geldige JPG-, PNG- of WebP-foto."
          : "De profielfoto kon niet worden bijgewerkt.");
        return false;
      }
      setRevision((current) => current + 1);
      setStatus(method === "DELETE" ? "Profielfoto verwijderd." : "Profielfoto opgeslagen.");
      router.refresh();
      return true;
    } catch {
      setError("De profielfoto kon niet worden bijgewerkt.");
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
      setError("Kies een foto van maximaal 2 MB.");
      return;
    }
    if (await save("PUT", file)) form.reset();
  }

  return (
    <section className="learner-profile-section" aria-labelledby="learner-photo-heading">
      <h2 id="learner-photo-heading">Profielfoto</h2>
      <p>Collega’s zien deze foto bij je gedeelde prestaties.</p>
      <form className="learner-photo-form" onSubmit={upload} aria-busy={pending}>
        <LearnerAvatar name={name} photoUrl={photoUrl ? `${photoUrl}&v=${revision}` : undefined} />
        <div className="form-field">
          <label htmlFor="learner-profile-photo">Kies een foto</label>
          <input id="learner-profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required disabled={pending} />
        </div>
        <button type="submit" className="secondary-action" disabled={pending}>Foto opslaan</button>
        {photoUrl ? <button type="button" className="secondary-action" onClick={() => void save("DELETE")} disabled={pending}>Foto verwijderen</button> : null}
      </form>
      <p role="status">{pending ? "Profielfoto bijwerken…" : status}</p>
      {error ? <p role="alert" className="error-message">{error}</p> : null}
    </section>
  );
}
