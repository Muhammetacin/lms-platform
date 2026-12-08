"use client";

import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { StatusBadge } from "@/components/status-badge";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { LearnerQuiz, QuizSubmission } from "@/lib/learner-quiz-core";
import type { QuizAddress } from "@/lib/quiz-author-core";
import { CrosswordGrid, crosswordAnswers, type CrosswordCells } from "@/components/crossword-grid";
import { MAX_QUIZ_OPEN_ANSWER_LENGTH, quizQuestionType, type QuizAnswer, type QuizResult } from "@/lib/quiz-core";

type Draft = number | number[] | string | null;

function emptyAnswers(quiz: LearnerQuiz): Draft[] {
  return quiz.questions.map((question) => {
    const type = quizQuestionType(question);
    return type === "MULTIPLE" ? [] : type === "OPEN" ? "" : null;
  });
}

function answered(answer: Draft) {
  return typeof answer === "number" || (Array.isArray(answer) && answer.length > 0) || (typeof answer === "string" && answer.trim() !== "");
}

export function QuizPlayer({ address, quiz }: { address: QuizAddress; quiz: LearnerQuiz }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const percent = interfaceNumber(language, { style: "percent" });
  const router = useRouter();
  const [answers, setAnswers] = useState<Draft[]>(() => emptyAnswers(quiz));
  const [result, setResult] = useState(quiz.latestResult);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const submissionRef = useRef<QuizSubmission | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState("");
  const [cells, setCells] = useState<CrosswordCells>({});
  const [attemptsUsed, setAttemptsUsed] = useState(quiz.attempts?.used ?? 0);
  const attemptsLeft = quiz.attempts ? quiz.attempts.max - attemptsUsed : null;

  useEffect(() => {
    if (result) resultHeading.current?.focus();
  }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    if (quiz.crossword && !Object.values(cells).some(Boolean)) {
      setError(t("Vul eerst letters in het rooster in.", "Önce bulmacaya harf yaz."));
      return;
    }
    if (!quiz.crossword && !answers.every(answered)) {
      setError(t("Beantwoord alle vragen voordat je de quiz indient.", "Testi göndermeden önce tüm soruları yanıtlayın."));
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setError("");
    try {
      const submitted = quiz.crossword ? crosswordAnswers(quiz.crossword, quiz.questions.length, cells) : answers as QuizAnswer[];
      if (!submissionRef.current || !("answers" in submissionRef.current) ||
        JSON.stringify(submissionRef.current.answers) !== JSON.stringify(submitted)) {
        submissionRef.current = { submissionId: crypto.randomUUID(), answers: submitted };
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
      if (response.status === 409) {
        submissionRef.current = null;
        const body = await response.json().catch(() => ({})) as { error?: string };
        if (body.error === "quiz_attempt_limit_reached") {
          if (quiz.attempts) setAttemptsUsed(quiz.attempts.max);
          setError(t("Je hebt al je pogingen gebruikt.", "Tüm deneme haklarını kullandın."));
          return;
        }
      }
      if (!response.ok) {
        setError(t("De quiz kon niet worden ingediend. Probeer het opnieuw.", "Test gönderilemedi. Lütfen tekrar deneyin."));
        return;
      }
      const body = await response.json() as { result: QuizResult };
      setResult(body.result);
      if (quiz.attempts) setAttemptsUsed((used) => Math.min(used + 1, quiz.attempts!.max));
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
      {result.pendingReview ? (
        <p><StatusBadge tone="info">{t("Wordt nagekeken", "Değerlendiriliyor")}</StatusBadge> · {t(
          "Je leraar kijkt je open antwoorden nog na. Je score kan daarna nog stijgen.",
          "Öğretmenin açık uçlu cevaplarını henüz değerlendiriyor. Puanın sonrasında artabilir.",
        )}</p>
      ) : null}
      {quiz.minimumScore !== undefined && !result.pendingReview ? <p><StatusBadge tone={result.passed ? "positive" : "negative"}>{result.passed ? t("Geslaagd", "Başarılı") : t("Nog niet geslaagd", "Henüz başarılı değil")}</StatusBadge> · {t(`Slaaggrens ${percent.format(quiz.minimumScore / 100)}`, `Geçme puanı ${percent.format(quiz.minimumScore / 100)}`)}</p> : null}
      {quiz.attempts ? (
        <p>{t(
          `Je hebt ${format(attemptsUsed)} van ${format(quiz.attempts.max)} pogingen gebruikt.`,
          `${format(quiz.attempts.max)} deneme hakkından ${format(attemptsUsed)} tanesini kullandın.`,
        )}</p>
      ) : null}
      {attemptsLeft === null || attemptsLeft > 0 ? (
        <button type="button" className="secondary-action" onClick={() => {
          setResult(null);
          setAnswers(emptyAnswers(quiz));
          setCells({});
          submissionRef.current = null;
        }}>{t("Opnieuw proberen", "Tekrar dene")}</button>
      ) : null}
    </section>
  );

  return (
    <form className="quiz-form" onSubmit={submit} noValidate>
      <p>{quiz.crossword
        ? t("Klik op een omschrijving of een vakje en typ de letters. Met de pijltjestoetsen wissel je tussen horizontaal en verticaal.", "Bir açıklamaya veya kareye tıkla ve harfleri yaz. Ok tuşlarıyla yatay ve dikey arasında geçiş yaparsın.")
        : t("Beantwoord elke vraag.", "Her soruyu yanıtlayın.")}</p>
      {quiz.attempts ? (
        <p>{t(
          `Poging ${format(Math.min(attemptsUsed + 1, quiz.attempts.max))} van ${format(quiz.attempts.max)}. Je kunt een poging niet terugnemen.`,
          `${format(quiz.attempts.max)} denemeden ${format(Math.min(attemptsUsed + 1, quiz.attempts.max))}. deneme. Gönderilen deneme geri alınamaz.`,
        )}</p>
      ) : null}
      {quiz.minimumScore !== undefined ? <p>{t(`Slaaggrens ${percent.format(quiz.minimumScore / 100)}`, `Geçme puanı ${percent.format(quiz.minimumScore / 100)}`)}</p> : null}
      {quiz.crossword ? (
        <div className="quiz-card">
          <CrosswordGrid layout={quiz.crossword} clues={quiz.questions.map(({ prompt }) => prompt)} cells={cells}
            onChange={(next) => { setCells(next); setError(""); }} disabled={pending} t={t} />
        </div>
      ) : quiz.questions.map((question, index) => (
        <fieldset className="quiz-card" key={index} disabled={pending}>
          <legend>{index + 1}. {question.prompt}</legend>
          {quizQuestionType(question) === "OPEN" ? (
            <div className="form-field">
              <label htmlFor={`quiz-answer-${index}`}>{t("Jouw antwoord", "Cevabın")}</label>
              <textarea id={`quiz-answer-${index}`} rows={4} maxLength={MAX_QUIZ_OPEN_ANSWER_LENGTH}
                value={typeof answers[index] === "string" ? answers[index] as string : ""}
                onChange={(event) => {
                  const text = event.currentTarget.value;
                  setAnswers((current) => current.map((value, i) => i === index ? text : value));
                  setError("");
                }} />
            </div>
          ) : quizQuestionType(question) === "MULTIPLE" ? (
            <>
              <p className="form-hint">{t("Kies alle juiste antwoorden.", "Tüm doğru cevapları seçin.")}</p>
              {question.options.map((option, optionIndex) => {
                const chosen = Array.isArray(answers[index]) ? answers[index] as number[] : [];
                return (
                  <label className="quiz-radio" key={optionIndex}>
                    <input type="checkbox" checked={chosen.includes(optionIndex)} onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      const next = checked ? [...chosen, optionIndex].sort((a, b) => a - b) : chosen.filter((value) => value !== optionIndex);
                      setAnswers((current) => current.map((value, i) => i === index ? next : value));
                      setError("");
                    }} />
                    {option}
                  </label>
                );
              })}
            </>
          ) : question.options.map((option, optionIndex) => (
            <label className="quiz-radio" key={optionIndex}>
              <input type="radio" name={`question-${index}`} checked={answers[index] === optionIndex} onChange={() => {
                setAnswers((current) => current.map((value, i) => i === index ? optionIndex : value));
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
