"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { TASK_FEEDBACK_LIMIT, TASK_TEXT_LIMIT, parseTaskReview, parseTaskSubmission } from "@/lib/course-task-core";

export function CourseTaskForm({ endpoint, review = false, suggestions = [], label }: {
  endpoint: string;
  review?: boolean;
  /** v1.4.13 (#215a): korte feedbackzinnen in de gekozen taal die de leraar met één klik invult. */
  suggestions?: string[];
  /** Toegankelijke naam van het formulier, bv. de naam van de leerling. */
  label?: string;
}) {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<{ text: string; requestId: string } | null>(null);
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || saved) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    let input;
    if (review) {
      const status = button instanceof HTMLButtonElement ? button.value : null;
      input = parseTaskReview({ status, feedback: text.trim() });
    } else {
      if (request.current?.text !== text) request.current = { text, requestId: crypto.randomUUID() };
      input = parseTaskSubmission(request.current);
    }
    if (!input) {
      setError(review ? t("Voeg geldige feedback toe bij het terugsturen.", "Gönderimi iade etmek için geçerli bir geri bildirim yazın.") : t("Voer een antwoord in binnen de toegestane lengte.", "İzin verilen uzunlukta bir cevap yazın."));
      return;
    }

    setError("");
    submitting.current = true;
    setPending(true);
    try {
      const response = await tenantFetch(endpoint, {
        method: review ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (response.status === 401) {
        router.replace("/login");
      } else if (response.status === 409) {
        setError(t("De status is inmiddels gewijzigd. Controleer de bijgewerkte inzending.", "Durum değişti. Güncellenmiş gönderimi kontrol edin."));
        router.refresh();
      } else if (!response.ok) {
        setError(t("Opslaan is niet gelukt. Probeer opnieuw.", "Kaydedilemedi. Tekrar deneyin."));
      } else {
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError(t("De server is niet bereikbaar. Probeer opnieuw.", "Sunucuya ulaşılamıyor. Tekrar deneyin."));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form className="quiz-form" onSubmit={submit} aria-label={label}>
      {review && suggestions.length ? (
        <div className="feedback-suggestions" role="group" aria-label={t("Snelle feedback", "Hızlı geri bildirim")}>
          {suggestions.map((suggestion) => (
            <button key={suggestion} type="button" className="feedback-suggestion" disabled={pending || saved}
              aria-pressed={text === suggestion} onClick={() => setText(suggestion)}>{suggestion}</button>
          ))}
        </div>
      ) : null}
      <div className="form-field">
        <label>
          {review ? t("Feedback", "Geri bildirim") : t("Jouw antwoord", "Yanıtınız")}
          <textarea rows={5} maxLength={review ? TASK_FEEDBACK_LIMIT : TASK_TEXT_LIMIT} disabled={pending || saved}
            value={text} onChange={(event) => setText(event.currentTarget.value)} required={!review} />
        </label>
      </div>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {saved ? <p role="status">{review ? t("Beoordeling opgeslagen.", "Değerlendirme kaydedildi.") : t("Inzending opgeslagen.", "Gönderim kaydedildi.")}</p> : null}
      <div className="quiz-actions">
        {review ? (
          <>
            <button type="submit" className="primary-action" value="APPROVED" disabled={pending || saved}>{t("Goedkeuren", "Onayla")}</button>
            <button type="submit" className="secondary-action" value="REJECTED" disabled={pending || saved}>{t("Terugsturen", "Geri gönder")}</button>
          </>
        ) : <button type="submit" className="primary-action" disabled={pending || saved}>{t("Taak indienen", "Görevi gönder")}</button>}
      </div>
    </form>
  );
}
