"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { StatusBadge } from "@/components/status-badge";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { LearnerQuiz, QuizSubmission } from "@/lib/learner-quiz-core";
import type { QuizAddress } from "@/lib/quiz-author-core";
import { sameQuizSelections, type QuizResult } from "@/lib/quiz-core";

export function QuizPlayer({ address, quiz }: { address: QuizAddress; quiz: LearnerQuiz }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const percent = interfaceNumber(language, { style: "percent" });
  const router = useRouter();
  const [selections, setSelections] = useState<number[]>(() => quiz.questions.map(() => -1));
  const [result, setResult] = useState(quiz.latestResult);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const submissionRef = useRef<QuizSubmission | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (result) resultHeading.current?.focus();
  }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    if (selections.some((selection) => selection < 0)) {
      setError(t("Beantwoord alle vragen voordat je de quiz indient.", "Testi göndermeden önce tüm soruları yanıtlayın."));
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setError("");
    try {
      if (!submissionRef.current || !sameQuizSelections(submissionRef.current.selections, selections)) {
        submissionRef.current = { submissionId: crypto.randomUUID(), selections };
      }
      const response = await tenantFetch(`/api/learn/courses/${address.courseId}/quizzes/${address.lessonId}/attempts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submissionRef.current),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (response.status === 403 || response.status === 404) {
        setError(t("Deze quiz is niet meer beschikbaar voor jouw account.", "Bu test artık hesabınız için kullanılamıyor."));
        return;
      }
      if (response.status === 409) submissionRef.current = null;
      if (!response.ok) {
        setError(t("De quiz kon niet worden ingediend. Probeer het opnieuw.", "Test gönderilemedi. Lütfen tekrar deneyin."));
        return;
      }
      const body = await response.json() as { result: QuizResult };
      setResult(body.result);
    } catch {
      setError(t("Indienen kon niet worden bevestigd. Probeer het opnieuw.", "Gönderim doğrulanamadı. Lütfen tekrar deneyin."));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  if (result) return (
    <section className="quiz-card" aria-labelledby="quiz-result-title">
      <h2 id="quiz-result-title" ref={resultHeading} tabIndex={-1}>{t("Je score", "Puanınız")}</h2>
      <p role="status">{t(`${format(result.score)} van ${format(result.totalQuestions)} punten`, `${format(result.totalQuestions)} üzerinden ${format(result.score)} puan`)}</p>
      {quiz.minimumScore !== undefined ? <p><StatusBadge tone={result.passed ? "positive" : "negative"}>{result.passed ? t("Geslaagd", "Başarılı") : t("Nog niet geslaagd", "Henüz başarılı değil")}</StatusBadge> · {t(`Slaaggrens ${percent.format(quiz.minimumScore / 100)}`, `Geçme puanı ${percent.format(quiz.minimumScore / 100)}`)}</p> : null}
      <button type="button" className="secondary-action" onClick={() => {
        setResult(null);
        setSelections(quiz.questions.map(() => -1));
        submissionRef.current = null;
      }}>{t("Opnieuw proberen", "Tekrar dene")}</button>
    </section>
  );

  return (
    <form className="quiz-form" onSubmit={submit} noValidate>
      <p>{t("Kies één antwoord per vraag.", "Her soru için bir yanıt seçin.")}</p>
      {quiz.minimumScore !== undefined ? <p>{t(`Slaaggrens ${percent.format(quiz.minimumScore / 100)}`, `Geçme puanı ${percent.format(quiz.minimumScore / 100)}`)}</p> : null}
      {quiz.questions.map((question, index) => (
        <fieldset className="quiz-card" key={index} disabled={pending}>
          <legend>{index + 1}. {question.prompt}</legend>
          {question.options.map((option, optionIndex) => (
            <label className="quiz-radio" key={optionIndex}>
              <input type="radio" name={`question-${index}`} checked={selections[index] === optionIndex} onChange={() => {
                setSelections((current) => current.map((value, i) => i === index ? optionIndex : value));
                setError("");
              }} />
              {option}
            </label>
          ))}
        </fieldset>
      ))}
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <div className="quiz-actions">
        <button type="submit" className="primary-action" disabled={pending}>{pending ? t("Bezig met indienen…", "Gönderiliyor…") : t("Quiz indienen", "Testi gönder")}</button>
      </div>
    </form>
  );
}
