"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useInterfaceLanguage } from "@/components/interface-language";
import { interfaceLocale, interfaceNumber, interfaceText } from "@/lib/interface-language";
import type { QuizAddress } from "@/lib/quiz-author-core";
import type { QuizAttemptForReview } from "@/lib/quiz-review-core";
import { tenantFetch } from "@/lib/tenant-fetch";

/** LMS-133: open answers waiting for a teacher. */
export function QuizReviewList({ address, attempts }: { address: QuizAddress; attempts: Array<Omit<QuizAttemptForReview, "submittedAt"> & { submittedAt: string }> }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const date = new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Brussels" });
  const router = useRouter();
  const [decisions, setDecisions] = useState<Record<string, Record<number, boolean>>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save(attempt: (typeof attempts)[number]) {
    const chosen = decisions[attempt.id] ?? {};
    if (attempt.openAnswers.some(({ questionIndex }) => chosen[questionIndex] === undefined)) {
      setErrors((current) => ({ ...current, [attempt.id]: t("Beoordeel elk open antwoord.", "Her açık uçlu cevabı değerlendirin.") }));
      return;
    }
    setPending(attempt.id);
    setErrors((current) => ({ ...current, [attempt.id]: "" }));
    try {
      const response = await tenantFetch(`/api/organizations/courses/${address.courseId}/quizzes/${address.lessonId}/attempts/${attempt.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decisions: attempt.openAnswers.map(({ questionIndex }) => ({ questionIndex, correct: chosen[questionIndex]! })) }),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        setErrors((current) => ({ ...current, [attempt.id]: response.status === 409
          ? t("Deze poging is al nagekeken. Vernieuw de pagina.", "Bu deneme zaten değerlendirildi. Sayfayı yenileyin.")
          : t("Het nakijken kon niet worden opgeslagen. Probeer het opnieuw.", "Değerlendirme kaydedilemedi. Tekrar deneyin.") }));
        return;
      }
      router.refresh();
    } catch {
      setErrors((current) => ({ ...current, [attempt.id]: t("Het nakijken kon niet worden opgeslagen. Probeer het opnieuw.", "Değerlendirme kaydedilemedi. Tekrar deneyin.") }));
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="quiz-review" aria-labelledby="quiz-review-title">
      <h2 id="quiz-review-title">{t("Open antwoorden nakijken", "Açık uçlu cevapları değerlendir")}</h2>
      {attempts.length === 0 ? <p>{t("Er wachten geen open antwoorden op nakijken.", "Değerlendirme bekleyen açık uçlu cevap yok.")}</p> : null}
      {attempts.map((attempt) => (
        <article className="quiz-card" key={attempt.id}>
          <h3>{attempt.learnerName}</h3>
          <p className="form-hint">
            {date.format(new Date(attempt.submittedAt))} · {t(
              `${format(attempt.score)} van ${format(attempt.totalQuestions)} punten zonder de open vragen`,
              `Açık uçlu sorular hariç ${format(attempt.totalQuestions)} üzerinden ${format(attempt.score)} puan`,
            )}
          </p>
          {attempt.openAnswers.map((open) => (
            <fieldset key={open.questionIndex} disabled={pending === attempt.id}>
              <legend>{format(open.questionIndex + 1)}. {open.prompt}</legend>
              <p className="preview-text">{open.answer}</p>
              {open.modelAnswer ? <p className="form-hint">{t("Voorbeeldantwoord: ", "Örnek cevap: ")}{open.modelAnswer}</p> : null}
              {[true, false].map((correct) => (
                <label className="quiz-radio" key={String(correct)}>
                  <input type="radio" name={`review-${attempt.id}-${open.questionIndex}`}
                    checked={decisions[attempt.id]?.[open.questionIndex] === correct}
                    onChange={() => setDecisions((current) => ({ ...current, [attempt.id]: { ...current[attempt.id], [open.questionIndex]: correct } }))} />
                  {correct ? t("Juist", "Doğru") : t("Niet juist", "Yanlış")}
                </label>
              ))}
            </fieldset>
          ))}
          {errors[attempt.id] ? <p className="error-message" role="alert">{errors[attempt.id]}</p> : null}
          <div className="quiz-actions">
            <button type="button" className="primary-action" disabled={pending === attempt.id} onClick={() => void save(attempt)}>
              {pending === attempt.id ? t("Opslaan…", "Kaydediliyor…") : t("Nakijken opslaan", "Değerlendirmeyi kaydet")}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
