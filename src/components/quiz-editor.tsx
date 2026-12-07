"use client";

import { UiIcon } from "./ui-icon.ts";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { AuthorQuiz, QuizAddress } from "@/lib/quiz-author-core";
import { MAX_QUIZ_OPTIONS, MAX_QUIZ_QUESTIONS, parseQuizDefinition } from "@/lib/quiz-core";

type DraftQuestion = { key: number; prompt: string; options: string[]; correctIndex: number | null };
const blankQuestion = (key: number): DraftQuestion => ({ key, prompt: "", options: ["", ""], correctIndex: null });

export function QuizEditor({ address, quiz, aiGenerationId = null }: {
  address: QuizAddress;
  quiz: AuthorQuiz;
  /** Set when the questions are an unsaved AI draft; saving marks that draft as applied. */
  aiGenerationId?: string | null;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const percent = interfaceNumber(language, { style: "percent" });
  const router = useRouter();
  const [questions, setQuestions] = useState<DraftQuestion[]>(() =>
    quiz.questions.length ? quiz.questions.map((question, index) => ({ ...question, key: index })) : [blankQuestion(0)],
  );
  const [minimumScore, setMinimumScore] = useState(quiz.minimumScore?.toString() ?? "");
  const nextKey = useRef(questions.length);
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function updateQuestion(key: number, update: (question: DraftQuestion) => DraftQuestion) {
    setNotice("");
    setError("");
    setQuestions((current) => current.map((question) => question.key === key ? update(question) : question));
  }

  function removeOption(question: DraftQuestion, index: number) {
    return {
      ...question,
      options: question.options.filter((_, optionIndex) => optionIndex !== index),
      correctIndex: question.correctIndex === index ? null
        : question.correctIndex !== null && question.correctIndex > index ? question.correctIndex - 1
          : question.correctIndex,
    };
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quiz.editable || pendingRef.current) return;
    setNotice("");
    const threshold = minimumScore === "" ? null : Number(minimumScore);
    if (threshold !== null && (!Number.isInteger(threshold) || threshold < 1 || threshold > 100)) {
      setError(t("Vul een slaaggrens tussen 1 en 100% in of laat het veld leeg.", "Geçme sınırını %1 ile %100 arasında girin veya boş bırakın."));
      return;
    }
    const definition = parseQuizDefinition({
      questions: questions.map(({ prompt, options, correctIndex }) => ({ prompt, options, correctIndex })),
    });
    if (!definition) {
      setError(t("Vul elke vraag en alle unieke antwoordopties in. Kies per vraag één juist antwoord. Gebruik maximaal 300 tekens per vraag en 180 per optie.", "Her soruyu ve birbirinden farklı tüm seçenekleri doldurun. Her soru için bir doğru cevap seçin. Sorular en fazla 300, seçenekler en fazla 180 karakter olabilir."));
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setError("");
    try {
      const response = await tenantFetch(`/api/organizations/courses/${address.courseId}/quizzes/${address.lessonId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questions: definition, minimumScore: threshold }),
      });
      if (response.status === 401) {
        router.replace("/login");
      } else if (response.status === 409) {
        setError(t("Deze cursus is inmiddels gepubliceerd. De quiz is vergrendeld.", "Bu kurs yayımlandı. Test kilitlendi."));
      } else if (response.status === 404 || response.status === 403) {
        setError(t("Deze quiz is niet meer beschikbaar voor jouw account.", "Bu test artık hesabınız için kullanılamıyor."));
      } else if (!response.ok) {
        setError(t("De quiz kon niet worden opgeslagen. Probeer het opnieuw.", "Test kaydedilemedi. Tekrar deneyin."));
      } else {
        setQuestions((current) => definition.map((question, index) => ({ ...question, key: current[index]!.key })));
        setNotice(t("Quiz opgeslagen.", "Test kaydedildi."));
        if (aiGenerationId) {
          void tenantFetch(`/api/organizations/ai-generations/${aiGenerationId}/apply`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          }).catch(() => undefined);
        }
      }
    } catch {
      setError(t("Opslaan kon niet worden bevestigd. Controleer de quiz voordat je het opnieuw probeert.", "Kaydetme işlemi doğrulanamadı. Tekrar denemeden önce testi kontrol edin."));
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  if (!quiz.editable) return (
    <section aria-label={t("Gepubliceerde quiz", "Yayımlanmış test")}>
      <p>{t("Gepubliceerde quiz · Alleen-lezen", "Yayımlanmış test · Salt okunur")}</p>
      {quiz.minimumScore != null ? <p>{t("Slaaggrens", "Geçme puanı")} {percent.format(quiz.minimumScore / 100)}</p> : null}
      <ol className="quiz-readonly">
        {quiz.questions.map((question, index) => (
          <li key={index} className="quiz-card">
            <h2>{question.prompt}</h2>
            <ol>
              {question.options.map((option, optionIndex) => (
                <li key={optionIndex}>{option}{question.correctIndex === optionIndex ? t(" (juist)", " (doğru)") : ""}</li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </section>
  );

  return (
    <form className="quiz-form" onSubmit={save} noValidate>
      {aiGenerationId ? (
        <p className="ai-quiz-draft-notice" role="note">
          {t(
            "AI-concept geladen. Controleer elke vraag en het juiste antwoord, pas aan waar nodig en sla daarna de quiz op.",
            "Yapay zekâ taslağı yüklendi. Her soruyu ve doğru cevabı kontrol edin, gerekirse düzenleyin ve ardından testi kaydedin.",
          )}
        </p>
      ) : null}
      <div className="form-field">
        <label htmlFor="quiz-minimum-score">{t("Slaaggrens (%)", "Geçme puanı (%)")}</label>
        <input id="quiz-minimum-score" type="number" step={1} min={1} max={100} value={minimumScore}
          disabled={pending} aria-describedby="quiz-minimum-help" onChange={(event) => {
            setMinimumScore(event.currentTarget.value);
            setNotice("");
            setError("");
          }} />
        <small id="quiz-minimum-help">{t("Laat leeg als elke ingediende poging meetelt voor afronding.", "Her gönderimin tamamlanma olarak sayılması için boş bırakın.")}</small>
      </div>
      {questions.map((question, index) => (
        <fieldset className="quiz-card" key={question.key} disabled={pending}>
          <legend>{t("Vraag", "Soru")} {format(index + 1)}</legend>
          <div className="form-field">
            <label htmlFor={`quiz-prompt-${question.key}`}>{t("Vraagtekst", "Soru metni")}</label>
            <input id={`quiz-prompt-${question.key}`} value={question.prompt} onChange={(event) => {
              const prompt = event.currentTarget.value;
              updateQuestion(question.key, (current) => ({ ...current, prompt }));
            }} />
          </div>
          {question.options.map((option, optionIndex) => (
            <div key={optionIndex} className="quiz-option">
              <div className="form-field">
                <label htmlFor={`quiz-option-${question.key}-${optionIndex}`}>{t("Optie", "Seçenek")} {format(optionIndex + 1)}</label>
                <input id={`quiz-option-${question.key}-${optionIndex}`} value={option} onChange={(event) => {
                  const text = event.currentTarget.value;
                  updateQuestion(question.key, (current) => ({
                    ...current,
                    options: current.options.map((value, i) => i === optionIndex ? text : value),
                  }));
                }} />
              </div>
              <label className="quiz-radio">
                <input type="radio" name={`quiz-correct-${question.key}`}
                  checked={question.correctIndex === optionIndex}
                  onChange={() => updateQuestion(question.key, (current) => ({ ...current, correctIndex: optionIndex }))} />
                {t("Juist antwoord", "Doğru cevap")} {optionIndex + 1}
              </label>
              {question.options.length > 2 ? (
                <button type="button" className="secondary-action" onClick={() =>
                  updateQuestion(question.key, (current) => removeOption(current, optionIndex))}>
                  {t("Verwijder optie", "Seçeneği sil")} {optionIndex + 1}
                </button>
              ) : null}
            </div>
          ))}
          <div className="quiz-actions">
            <button type="button" className="secondary-action ui-action-with-icon" disabled={question.options.length >= MAX_QUIZ_OPTIONS}
              onClick={() => updateQuestion(question.key, (current) => ({ ...current, options: [...current.options, ""] }))}>
              <UiIcon name="plus" />{t("Optie toevoegen", "Seçenek ekle")}
            </button>
            {questions.length > 1 ? (
              <button type="button" className="secondary-action" onClick={() => {
                setNotice("");
                setQuestions((current) => current.filter(({ key }) => key !== question.key));
              }}>{t("Verwijder vraag", "Soruyu sil")} {index + 1}</button>
            ) : null}
          </div>
        </fieldset>
      ))}
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <p className="quiz-notice" role="status">{notice}</p>
      <div className="quiz-actions">
        <button type="button" className="secondary-action ui-action-with-icon" disabled={pending || questions.length >= MAX_QUIZ_QUESTIONS}
          onClick={() => {
            const question = blankQuestion(nextKey.current++);
            setNotice("");
            setQuestions((current) => [...current, question]);
          }}><UiIcon name="plus" />{t("Vraag toevoegen", "Soru ekle")}</button>
        <button type="submit" className="primary-action" disabled={pending}>{pending ? t("Opslaan…", "Kaydediliyor…") : t("Quiz opslaan", "Testi kaydet")}</button>
      </div>
    </form>
  );
}
