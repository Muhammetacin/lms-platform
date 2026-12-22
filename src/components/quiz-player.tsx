"use client";

import Link from "next/link";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { LearnerQuiz, QuizAnswerReview, QuizSubmission } from "@/lib/learner-quiz-core";
import type { QuizAddress } from "@/lib/quiz-author-core";
import { CrosswordGrid, crosswordAnswers, type CrosswordCells } from "@/components/crossword-grid";
import { KIconTile, KProgressBar, KScoreRing, KStatusText } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { parseQuizDraft, quizDraftKey, serializeQuizDraft, type QuizDraftAnswer as Draft } from "@/lib/quiz-draft";
import { MAX_QUIZ_OPEN_ANSWER_LENGTH, quizQuestionType, type QuizAnswer, type QuizResult } from "@/lib/quiz-core";

type Stage = "start" | "questions" | "result" | "review";

const letters = "ABCDEFGHIJ";

function emptyAnswers(quiz: LearnerQuiz): Draft[] {
  return quiz.questions.map((question) => {
    const type = quizQuestionType(question);
    return type === "MULTIPLE" ? [] : type === "OPEN" ? "" : null;
  });
}

function answered(answer: Draft) {
  return typeof answer === "number" || (Array.isArray(answer) && answer.length > 0) || (typeof answer === "string" && answer.trim() !== "");
}

// Without storage (private window, full) the quiz works as before, only without a safety net.
function readDraft(key: string) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

function writeDraft(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch { /* See readDraft. */ }
}

/**
 * Kademe 2.0 (v1.4.14, #211): startscherm, één vraag per scherm met "Vraag 3 van 8", antwoordrijen met lettertegels,
 * een resultaatkaart met scorering en een antwoordoverzicht. Het juiste antwoord staat er pas als er geen poging meer
 * over is (REGELS 5.4). Een kruiswoordraadsel blijft één rooster.
 */
export function QuizPlayer({ userId, address, quiz, next, coursePath }: {
  /** De aangemelde leerling: bewaarde antwoorden zijn alleen voor hem. */
  userId: string;
  address: QuizAddress;
  quiz: LearnerQuiz;
  /** De volgende les (of terug naar de cursus) na een geslaagde poging. */
  next: { href: string; label: string };
  coursePath: string;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const percent = interfaceNumber(language, { style: "percent" });
  const router = useRouter();
  const [answers, setAnswers] = useState<Draft[]>(() => emptyAnswers(quiz));
  const [result, setResult] = useState(quiz.latestResult);
  const [review, setReview] = useState<QuizAnswerReview[] | undefined>(quiz.review);
  const [stage, setStage] = useState<Stage>(quiz.latestResult ? "result" : "start");
  const [current, setCurrent] = useState(0);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const submissionRef = useRef<QuizSubmission | null>(null);
  const focusTarget = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const [error, setError] = useState("");
  const [cells, setCells] = useState<CrosswordCells>({});
  const [attemptsUsed, setAttemptsUsed] = useState(quiz.attempts?.used ?? 0);
  const attemptsLeft = quiz.attempts ? quiz.attempts.max - attemptsUsed : null;
  const total = quiz.questions.length;
  const startLabel = quiz.kind === "TEST" ? t("Start de toets", "Sınavı başlat") : quiz.kind === "EXAM" ? t("Start het examen", "Final sınavını başlat")
    : quiz.kind === "CROSSWORD" ? t("Start het kruiswoordraadsel", "Bulmacayı başlat") : t("Start de quiz", "Testi başlat");
  const passMark = quiz.minimumScore !== undefined ? percent.format(quiz.minimumScore / 100) : null;

  // LMS-188 (#267): antwoorden van een lopende poging blijven bewaard in dit tabblad.
  const draftKey = quizDraftKey(userId, address.lessonId);
  const [restored, setRestored] = useState(false);
  const initialQuiz = useRef(quiz);
  useEffect(() => {
    // Pas na het laden, want de server kent de bewaarde antwoorden niet.
    const frame = requestAnimationFrame(() => {
      const draft = parseQuizDraft(readDraft(draftKey), initialQuiz.current);
      if (!draft) return;
      submissionRef.current = draft.submission;
      setAnswers(draft.answers);
      setCells(draft.cells);
      setCurrent(draft.current);
      setRestored(true);
      setStage("questions");
    });
    return () => cancelAnimationFrame(frame);
  }, [draftKey]);

  const hasAnswers = Object.values(cells).some(Boolean) || answers.some(answered);
  useEffect(() => {
    if (stage !== "questions" || !hasAnswers) return;
    writeDraft(draftKey, serializeQuizDraft(quiz, { current, answers, cells, submission: submissionRef.current }, attemptsUsed));
  }, [stage, hasAnswers, draftKey, quiz, current, answers, cells, attemptsUsed]);

  // Bij elke nieuwe stap of vraag gaat de focus naar de kop, zodat een schermlezer meeleest. Niet bij het laden.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    focusTarget.current?.focus();
  }, [stage, current]);

  function restart() {
    writeDraft(draftKey, null);
    setRestored(false);
    setAnswers(emptyAnswers(quiz));
    setCells({});
    setCurrent(0);
    setError("");
    submissionRef.current = null;
    // Met een beperkt aantal pogingen eerst weer het startscherm, met de waarschuwing voor de laatste poging.
    setStage(quiz.attempts ? "start" : "questions");
  }

  function goNext() {
    if (!answered(answers[current] ?? null)) {
      setError(quizQuestionType(quiz.questions[current]!) === "OPEN"
        ? t("Schrijf eerst je antwoord.", "Önce cevabını yaz.")
        : t("Kies eerst een antwoord.", "Önce bir cevap seç."));
      return;
    }
    setError("");
    setCurrent((index) => Math.min(index + 1, total - 1));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    if (quiz.crossword && !Object.values(cells).some(Boolean)) {
      setError(t("Vul eerst letters in het rooster in.", "Önce bulmacaya harf yaz."));
      return;
    }
    if (!quiz.crossword && !answers.every(answered)) {
      const missing = answers.findIndex((answer) => !answered(answer));
      setCurrent(missing);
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
      writeDraft(draftKey, serializeQuizDraft(quiz, { current, answers, cells, submission: submissionRef.current }, attemptsUsed));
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
          writeDraft(draftKey, null);
          if (quiz.attempts) setAttemptsUsed(quiz.attempts.max);
          setError(t("Je hebt al je pogingen gebruikt.", "Tüm deneme haklarını kullandın."));
          return;
        }
      }
      if (!response.ok) {
        setError(t("De quiz kon niet worden ingediend. Probeer het opnieuw.", "Test gönderilemedi. Lütfen tekrar deneyin."));
        return;
      }
      const body = await response.json() as { result: QuizResult; review?: QuizAnswerReview[] };
      writeDraft(draftKey, null);
      setRestored(false);
      setResult(body.result);
      setReview(body.review);
      setStage("result");
      if (quiz.attempts) setAttemptsUsed((used) => Math.min(used + 1, quiz.attempts!.max));
      // Mijn cursussen en de cursuspagina tonen meteen de nieuwe stand.
      router.refresh();
    } catch {
      setError(t("Indienen kon niet worden bevestigd. Je antwoorden blijven bewaard. Controleer je internet en probeer het opnieuw.", "Gönderim doğrulanamadı. Cevapların kayıtlı kalır. İnternetini kontrol edip tekrar dene."));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  const attemptText = quiz.attempts
    ? t(`Poging ${format(Math.min(attemptsUsed + 1, quiz.attempts.max))} van ${format(quiz.attempts.max)}`,
      `${format(quiz.attempts.max)} denemeden ${format(Math.min(attemptsUsed + 1, quiz.attempts.max))}. deneme`)
    : null;

  /* ---------- Startscherm ---------- */
  if (stage === "start") {
    const lastAttempt = attemptsLeft === 1;
    const noAttempts = attemptsLeft !== null && attemptsLeft <= 0;
    return (
      <section className="quiz-start" aria-labelledby="quiz-start-title">
        <KIconTile icon={quiz.crossword ? "puzzle" : "quiz"} tone="accent" />
        <h2 id="quiz-start-title" ref={focusTarget} tabIndex={-1}>{t("Klaar om te beginnen?", "Başlamaya hazır mısın?")}</h2>
        <ul className="quiz-start-facts">
          <li><UiIcon name="quiz" />{quiz.crossword
            ? t(`${format(total)} woorden`, `${format(total)} kelime`)
            : total === 1 ? t("1 vraag", "1 soru") : t(`${format(total)} vragen`, `${format(total)} soru`)}</li>
          {passMark ? <li><UiIcon name="target" />{t(`Slaaggrens ${passMark}`, `Geçme puanı ${passMark}`)}</li> : null}
          <li><UiIcon name="refresh" />{attemptText ?? t("Je mag zo vaak proberen als je wilt", "İstediğin kadar deneyebilirsin")}</li>
        </ul>
        {lastAttempt ? (
          <p className="quiz-start-warning" role="note">
            <KStatusText status="warning">{t("Dit is je laatste poging. Neem rustig de tijd.", "Bu son denemen. Acele etme.")}</KStatusText>
          </p>
        ) : null}
        {quiz.attempts && !noAttempts ? (
          <p className="quiz-start-note">{t("Je kunt een poging niet terugnemen.", "Gönderilen deneme geri alınamaz.")}</p>
        ) : null}
        {noAttempts ? (
          <p className="quiz-start-note">{t("Je hebt al je pogingen gebruikt.", "Tüm deneme haklarını kullandın.")}</p>
        ) : (
          <button type="button" className="primary-action ui-action-with-icon quiz-start-button" onClick={() => setStage("questions")}>
            {startLabel}<UiIcon name="arrow" />
          </button>
        )}
      </section>
    );
  }

  /* ---------- Resultaat en antwoordoverzicht ---------- */
  if ((stage === "result" || stage === "review") && result) {
    const waiting = result.pendingReview === true;
    const passed = waiting ? false : quiz.minimumScore === undefined ? true : result.passed === true;
    const canRetry = attemptsLeft === null || attemptsLeft > 0;
    const title = waiting ? t("Ingeleverd!", "Teslim edildi!")
      : quiz.minimumScore === undefined
        ? (result.score === result.totalQuestions ? t("Alles goed!", "Hepsi doğru!") : t("Goed geprobeerd!", "İyi deneme!"))
        : passed ? t("Goed gedaan!", "Aferin!") : result.score > 0 ? t("Bijna!", "Az kaldı!") : t("Nog niet gelukt", "Henüz olmadı");
    const text = waiting
      ? t("Je leraar kijkt je open antwoorden nog na. Je score kan daarna nog stijgen.", "Öğretmenin açık uçlu cevaplarını henüz değerlendiriyor. Puanın sonrasında artabilir.")
      : passed
        ? (next.href === coursePath ? t("Je hebt de laatste les van deze cursus gehaald.", "Bu kursun son dersini geçtin.") : t("Op naar de volgende les!", "Sıradaki derse geç!"))
        : canRetry
          ? t("Bekijk welke vragen nog niet goed waren en probeer het opnieuw.", "Hangi soruların yanlış olduğuna bak ve tekrar dene.")
          : t("Je pogingen zijn op. Bekijk de juiste antwoorden of vraag je leraar om hulp.", "Deneme hakların bitti. Doğru cevaplara bak veya öğretmeninden yardım iste.");
    const primary = !waiting && passed
      ? <Link className="primary-action ui-action-with-icon" href={next.href} prefetch={false}>{next.label}<UiIcon name="arrow" /></Link>
      : canRetry
        ? <button type="button" className="primary-action" onClick={restart}>{t("Opnieuw proberen", "Tekrar dene")}</button>
        : <Link className="primary-action" href={coursePath} prefetch={false}>{t("Terug naar de cursus", "Kursa dön")}</Link>;
    const showReviewButton = review && stage === "result";

    return (
      <div className="quiz-outcome">
        <section className="k-result-card quiz-result" data-passed={passed ? "true" : "false"} aria-labelledby="quiz-result-title">
          <KScoreRing score={result.score} total={result.totalQuestions} size={140} passed={passed} language={language} />
          <h2 id="quiz-result-title" className="k-result-card-title" ref={stage === "result" ? focusTarget : undefined} tabIndex={-1}>{title}</h2>
          <p className="k-result-card-text">{text}</p>
          <p className="quiz-result-score" role="status">{t(`${format(result.score)} van ${format(result.totalQuestions)} punten`, `${format(result.totalQuestions)} üzerinden ${format(result.score)} puan`)}</p>
          {waiting ? <p className="quiz-result-status"><KStatusText status="waiting">{t("Wordt nagekeken", "Değerlendiriliyor")}</KStatusText></p> : null}
          {passMark && !waiting ? (
            <p className="quiz-result-status"><KStatusText status={passed ? "done" : "info"}>{passed
              ? t(`Geslaagd · Slaaggrens ${passMark}`, `Başarılı · Geçme puanı ${passMark}`)
              : t(`Nog niet geslaagd · Slaaggrens ${passMark}`, `Henüz başarılı değil · Geçme puanı ${passMark}`)}</KStatusText></p>
          ) : null}
          {quiz.attempts ? (
            <p className="quiz-result-attempts">{t(
              `Je hebt ${format(attemptsUsed)} van ${format(quiz.attempts.max)} pogingen gebruikt.`,
              `${format(quiz.attempts.max)} deneme hakkından ${format(attemptsUsed)} tanesini kullandın.`,
            )}</p>
          ) : null}
          <div className="k-result-card-actions">
            {primary}
            {showReviewButton ? (
              <button type="button" className="secondary-action" onClick={() => setStage("review")}>{t("Antwoorden bekijken", "Cevaplara bak")}</button>
            ) : null}
            {!waiting && passed && canRetry ? (
              <button type="button" className="quiz-result-retry" onClick={restart}>{t("Opnieuw proberen", "Tekrar dene")}</button>
            ) : null}
          </div>
        </section>
        {stage === "review" && review ? (
          <AnswerOverview review={review} revealed={review.some((item) => item.correctAnswer !== undefined)} canRetry={canRetry}
            headingRef={focusTarget} />
        ) : null}
      </div>
    );
  }

  const restoredNote = restored ? (
    <p className="k-note" data-tone="info" role="status">
      <UiIcon name="info" /><span>{t("Je antwoorden waren bewaard. Ga verder waar je gebleven was.", "Cevapların kayıtlıydı. Kaldığın yerden devam et.")}</span>
    </p>
  ) : null;

  /* ---------- Kruiswoordraadsel: één rooster ---------- */
  if (quiz.crossword) {
    return (
      <form className="quiz-form quiz-crossword" onSubmit={submit} noValidate>
        <h2 className="k-visually-hidden" ref={focusTarget} tabIndex={-1}>{t("Rooster", "Bulmaca")}</h2>
        {restoredNote}
        <p>{t("Klik op een omschrijving of een vakje en typ de letters. Met de pijltjestoetsen wissel je tussen horizontaal en verticaal.", "Bir açıklamaya veya kareye tıkla ve harfleri yaz. Ok tuşlarıyla yatay ve dikey arasında geçiş yaparsın.")}</p>
        <div className="quiz-card">
          <CrosswordGrid layout={quiz.crossword} clues={quiz.questions.map(({ prompt }) => prompt)} cells={cells}
            onChange={(nextCells) => { setCells(nextCells); setError(""); }} disabled={pending} t={t} />
        </div>
        {error ? <p className="error-message" role="alert">{error}</p> : null}
        <div className="quiz-actions">
          <button type="submit" className="primary-action" disabled={pending}>{pending ? t("Bezig met indienen…", "Gönderiliyor…") : t("Quiz indienen", "Testi gönder")}</button>
        </div>
      </form>
    );
  }

  /* ---------- Eén vraag per scherm ---------- */
  const question = quiz.questions[current]!;
  const type = quizQuestionType(question);
  const isLast = current === total - 1;
  const value = answers[current] ?? null;
  const setValue = (nextValue: Draft) => {
    setAnswers((list) => list.map((item, index) => index === current ? nextValue : item));
    setError("");
  };

  return (
    <form className="quiz-step" onSubmit={isLast ? submit : (event) => { event.preventDefault(); goNext(); }} noValidate>
      <div className="quiz-step-progress">
        <h2 ref={focusTarget} tabIndex={-1}>{t(`Vraag ${format(current + 1)} van ${format(total)}`, `Soru ${format(current + 1)} / ${format(total)}`)}</h2>
        <KProgressBar done={current} total={total} label={t("Beantwoorde vragen", "Yanıtlanan sorular")} language={language} />
        {attemptText ? <p className="quiz-step-attempt">{attemptText}</p> : null}
      </div>
      {restoredNote}
      <fieldset className="quiz-question" disabled={pending}>
        <legend>{question.prompt}</legend>
        {type === "OPEN" ? (
          <div className="form-field">
            <label htmlFor={`quiz-answer-${current}`}>{t("Jouw antwoord", "Cevabın")}</label>
            <textarea id={`quiz-answer-${current}`} rows={5} maxLength={MAX_QUIZ_OPEN_ANSWER_LENGTH}
              value={typeof value === "string" ? value : ""} onChange={(event) => setValue(event.currentTarget.value)} />
          </div>
        ) : (
          <>
            {type === "MULTIPLE" ? <p className="form-hint">{t("Kies alle juiste antwoorden.", "Tüm doğru cevapları seçin.")}</p> : null}
            <div className="quiz-options">
              {question.options.map((option, optionIndex) => {
                const chosen = type === "MULTIPLE" ? (Array.isArray(value) ? value : []).includes(optionIndex) : value === optionIndex;
                return (
                  <label className="quiz-option" key={optionIndex} data-chosen={chosen ? "true" : undefined}>
                    <input className="quiz-option-input" type={type === "MULTIPLE" ? "checkbox" : "radio"} name={`question-${current}`}
                      checked={chosen} onChange={(event) => {
                        if (type !== "MULTIPLE") return setValue(optionIndex);
                        const list = Array.isArray(value) ? value : [];
                        setValue(event.currentTarget.checked ? [...list, optionIndex].sort((a, b) => a - b) : list.filter((item) => item !== optionIndex));
                      }} />
                    <span className="quiz-option-letter" aria-hidden="true">{letters[optionIndex] ?? optionIndex + 1}</span>
                    <span className="quiz-option-text">{option}</span>
                    <span className="quiz-option-check" aria-hidden="true">{chosen ? <UiIcon name="check" /> : null}</span>
                  </label>
                );
              })}
            </div>
          </>
        )}
      </fieldset>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <div className="quiz-step-actions">
        {current > 0 ? (
          <button type="button" className="secondary-action ui-action-with-icon" onClick={() => { setError(""); setCurrent(current - 1); }} disabled={pending}>
            <UiIcon name="previous" />{t("Vorige vraag", "Önceki soru")}
          </button>
        ) : <span />}
        {isLast ? (
          <button type="submit" className="primary-action" disabled={pending}>{pending ? t("Bezig met indienen…", "Gönderiliyor…") : t("Quiz indienen", "Testi gönder")}</button>
        ) : (
          <button type="submit" className="primary-action ui-action-with-icon">{t("Volgende vraag", "Sonraki soru")}<UiIcon name="arrow" /></button>
        )}
      </div>
    </form>
  );
}

function reviewAnswerText(item: QuizAnswerReview, answer: QuizAnswerReview["answer"] | null | undefined) {
  if (answer === null || answer === undefined) return "";
  if (typeof answer === "string") return answer;
  const indexes = Array.isArray(answer) ? answer : [answer];
  return indexes.map((index) => `${letters[index] ?? index + 1}. ${item.options[index] ?? ""}`).join(", ");
}

function AnswerOverview({ review, revealed, canRetry, headingRef }: {
  review: QuizAnswerReview[];
  revealed: boolean;
  canRetry: boolean;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const hasWrong = review.some((item) => item.correct === false);
  return (
    <section className="quiz-overview" aria-labelledby="quiz-overview-title">
      <h2 id="quiz-overview-title" ref={headingRef} tabIndex={-1}>{t("Jouw antwoorden", "Cevapların")}</h2>
      {hasWrong && !revealed ? (
        <p className="quiz-overview-note">{canRetry
          ? t("Het juiste antwoord zie je pas als je geen pogingen meer hebt. Zo kun je het zelf nog eens proberen.", "Doğru cevabı, deneme hakkın kalmadığında görürsün. Böylece kendin tekrar deneyebilirsin.")
          : t("Vraag je leraar naar de juiste antwoorden.", "Doğru cevapları öğretmenine sor.")}</p>
      ) : null}
      <ol className="quiz-overview-list">
        {review.map((item, index) => (
          <li key={index} className="quiz-overview-item" data-correct={item.correct === null ? "waiting" : item.correct ? "true" : "false"}>
            <p className="quiz-overview-number">{t(`Vraag ${format(index + 1)}`, `Soru ${format(index + 1)}`)}</p>
            <p className="quiz-overview-prompt">{item.prompt}</p>
            <p className="quiz-overview-answer"><span>{t("Jouw antwoord", "Cevabın")}</span> {reviewAnswerText(item, item.answer)}</p>
            <KStatusText status={item.correct === null ? "waiting" : item.correct ? "done" : "error"}>
              {item.correct === null ? t("Wordt nagekeken", "Değerlendiriliyor") : item.correct ? t("Goed", "Doğru") : t("Fout", "Yanlış")}
            </KStatusText>
            {item.correct === false && item.correctAnswer !== undefined && item.correctAnswer !== null ? (
              <p className="quiz-overview-correct"><span>{t("Juiste antwoord", "Doğru cevap")}</span> {reviewAnswerText(item, item.correctAnswer)}</p>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
