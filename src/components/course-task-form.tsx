"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { TASK_FEEDBACK_LIMIT, TASK_TEXT_LIMIT, parseTaskReview, parseTaskSubmission } from "@/lib/course-task-core";

export function CourseTaskForm({ endpoint, review = false }: { endpoint: string; review?: boolean }) {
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
      setError(review ? "Voeg geldige feedback toe bij het terugsturen." : "Voer een antwoord in binnen de toegestane lengte.");
      return;
    }

    setError("");
    submitting.current = true;
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: review ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (response.status === 401) {
        router.replace("/login");
      } else if (response.status === 409) {
        setError("De status is inmiddels gewijzigd. Controleer de bijgewerkte inzending.");
        router.refresh();
      } else if (!response.ok) {
        setError("Opslaan is niet gelukt. Probeer opnieuw.");
      } else {
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError("De server is niet bereikbaar. Probeer opnieuw.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form className="quiz-form" onSubmit={submit}>
      <div className="form-field">
        <label>
          {review ? "Feedback" : "Jouw antwoord"}
          <textarea rows={5} maxLength={review ? TASK_FEEDBACK_LIMIT : TASK_TEXT_LIMIT} disabled={pending || saved}
            value={text} onChange={(event) => setText(event.currentTarget.value)} required={!review} />
        </label>
      </div>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      {saved ? <p role="status">{review ? "Beoordeling opgeslagen." : "Inzending opgeslagen."}</p> : null}
      <div className="quiz-actions">
        {review ? (
          <>
            <button type="submit" className="primary-action" value="APPROVED" disabled={pending || saved}>Goedkeuren</button>
            <button type="submit" className="secondary-action" value="REJECTED" disabled={pending || saved}>Terugsturen</button>
          </>
        ) : <button type="submit" className="primary-action" disabled={pending || saved}>Taak indienen</button>}
      </div>
    </form>
  );
}
