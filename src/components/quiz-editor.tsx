"use client";

import { UiIcon } from "./ui-icon.ts";
import { tenantFetch } from "@/lib/tenant-fetch";
import { interfaceNumber, interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { AuthorQuiz, QuizAddress } from "@/lib/quiz-author-core";
import { quizKindLabel } from "./quiz-kind.ts";
import { MAX_CROSSWORD_WORD_LENGTH, MIN_CROSSWORD_WORDS } from "@/lib/crossword-core";
import {
  MAX_QUIZ_ATTEMPTS,
  MAX_QUIZ_MODEL_ANSWER_LENGTH,
  MAX_QUIZ_OPTIONS,
  parseQuizDefinition,
  quizKinds,
  quizQuestionLimit,
  quizQuestionType,
  type QuizKind,
  type AuthorQuizQuestion,
  type QuizQuestionType,
} from "@/lib/quiz-core";

type DraftQuestion = { key: number; type: QuizQuestionType; prompt: string; options: string[]; correct: number[]; modelAnswer: string };
const blankQuestion = (key: number): DraftQuestion => ({ key, type: "SINGLE", prompt: "", options: ["", ""], correct: [], modelAnswer: "" });

type DraftWord = { key: number; word: string; clue: string };

function draftWords(quiz: AuthorQuiz): DraftWord[] {
  const words = quiz.questions.flatMap((question, key) => question.type === "WORD" ? [{ key, word: question.word, clue: question.prompt }] : []);
  return words.length ? words : Array.from({ length: MIN_CROSSWORD_WORDS }, (_, key) => ({ key, word: "", clue: "" }));
}

function draftQuestion(question: AuthorQuizQuestion, key: number): DraftQuestion {
  const type = quizQuestionType(question);
  if (question.type === "WORD") return { key, type: "SINGLE", prompt: "", options: ["", ""], correct: [], modelAnswer: "" };
  if (question.type === "OPEN") return { key, type, prompt: question.prompt, options: ["", ""], correct: [], modelAnswer: question.modelAnswer ?? "" };
  if (question.type === "MULTIPLE") return { key, type, prompt: question.prompt, options: question.options, correct: question.correctIndexes, modelAnswer: "" };
  return { key, type, prompt: question.prompt, options: question.options, correct: [question.correctIndex], modelAnswer: "" };
}

/** Shape sent to the server; incomplete questions are caught by parseQuizDefinition. */
function definitionQuestion(question: DraftQuestion) {
  if (question.type === "OPEN") return { type: "OPEN", prompt: question.prompt, modelAnswer: question.modelAnswer };
  if (question.type === "MULTIPLE") return { type: "MULTIPLE", prompt: question.prompt, options: question.options, correctIndexes: question.correct };
  const correctIndex = question.correct.length === 1 ? question.correct[0] : null;
  return question.type === "TRUE_FALSE"
    ? { type: "TRUE_FALSE", prompt: question.prompt, options: question.options, correctIndex }
    : { prompt: question.prompt, options: question.options, correctIndex };
}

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
    quiz.questions.length && quiz.settings?.kind !== "CROSSWORD" ? quiz.questions.map(draftQuestion) : [blankQuestion(0)],
  );
  // LMS-135: a crossword keeps its own list of words and clues.
  const [words, setWords] = useState<DraftWord[]>(() => draftWords(quiz));
  const nextWordKey = useRef(words.length);
  const [minimumScore, setMinimumScore] = useState(quiz.minimumScore?.toString() ?? "");
  const [kind, setKind] = useState<QuizKind>(quiz.settings?.kind ?? "QUIZ");
  const [maxAttempts, setMaxAttempts] = useState(quiz.settings?.maxAttempts?.toString() ?? "");
  const questionLimit = quizQuestionLimit(kind);
  const crossword = kind === "CROSSWORD";

  function updateWord(key: number, update: Partial<DraftWord>) {
    setNotice("");
    setError("");
    setWords((current) => current.map((word) => word.key === key ? { ...word, ...update } : word));
  }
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
      correct: question.correct.filter((value) => value !== index).map((value) => value > index ? value - 1 : value),
    };
  }

  function changeType(question: DraftQuestion, type: QuizQuestionType): DraftQuestion {
    if (type === "TRUE_FALSE") return { ...question, type, options: [t("Waar", "Doğru"), t("Onwaar", "Yanlış")], correct: [] };
    const options = question.type === "TRUE_FALSE" ? ["", ""] : question.options;
    return { ...question, type, options, correct: type === "MULTIPLE" ? question.correct : question.correct.slice(0, 1) };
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
    if ((kind === "TEST" || kind === "EXAM") && threshold === null) {
      setError(t("Een toets of examen heeft een slaaggrens nodig.", "Yazılı veya sınav için geçme puanı gereklidir."));
      return;
    }
    const attempts = maxAttempts === "" ? null : Number(maxAttempts);
    if (attempts !== null && (!Number.isInteger(attempts) || attempts < 1 || attempts > MAX_QUIZ_ATTEMPTS)) {
      setError(t(`Vul 1 tot ${MAX_QUIZ_ATTEMPTS} pogingen in of laat het veld leeg.`, `1 ile ${MAX_QUIZ_ATTEMPTS} arasında deneme hakkı girin veya boş bırakın.`));
      return;
    }
    if (!crossword && questions.length > questionLimit) {
      setError(t(`Een ${quizKindLabel(kind, t).toLowerCase()} heeft hoogstens ${questionLimit} vragen.`, `${quizKindLabel(kind, t)} en fazla ${questionLimit} soru içerebilir.`));
      return;
    }
    const definition = parseQuizDefinition({
      questions: crossword ? words.map(({ word, clue }) => ({ type: "WORD", prompt: clue, word })) : questions.map(definitionQuestion),
    });
    if (crossword && (!definition || definition.length < MIN_CROSSWORD_WORDS)) {
      setError(t(
        `Vul minstens ${MIN_CROSSWORD_WORDS} woorden met een omschrijving in. Een woord bestaat alleen uit letters (2 tot ${MAX_CROSSWORD_WORD_LENGTH}), zonder spaties.`,
        `Açıklamasıyla birlikte en az ${MIN_CROSSWORD_WORDS} kelime girin. Bir kelime yalnızca harflerden oluşur (2 ile ${MAX_CROSSWORD_WORD_LENGTH} arası), boşluk içermez.`,
      ));
      return;
    }
    if (!definition) {
      setError(t(
        "Vul elke vraag en alle unieke antwoordopties in. Kies per vraag het juiste antwoord, of bij meerdere juiste antwoorden minstens één. Gebruik maximaal 300 tekens per vraag en 180 per optie.",
        "Her soruyu ve birbirinden farklı tüm seçenekleri doldurun. Her soru için doğru cevabı, birden fazla doğru cevapta en az birini seçin. Sorular en fazla 300, seçenekler en fazla 180 karakter olabilir.",
      ));
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setError("");
    try {
      const response = await tenantFetch(`/api/organizations/courses/${address.courseId}/quizzes/${address.lessonId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questions: definition, minimumScore: threshold, kind, maxAttempts: attempts }),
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
        if (!crossword) setQuestions((current) => definition.map((question, index) => draftQuestion(question, current[index]!.key)));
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

  function typeLabel(type: QuizQuestionType) {
    return type === "MULTIPLE" ? t("Meerdere juiste antwoorden", "Birden fazla doğru cevap")
      : type === "TRUE_FALSE" ? t("Waar of onwaar", "Doğru veya yanlış")
        : type === "OPEN" ? t("Open vraag (nakijken door leraar)", "Açık uçlu soru (öğretmen değerlendirir)")
          : t("Eén juist antwoord", "Tek doğru cevap");
  }

  if (!quiz.editable) return (
    <section aria-label={t("Gepubliceerde quiz", "Yayımlanmış test")}>
      <ul className="quiz-meta">
        <li>{t("Gepubliceerde quiz · Alleen-lezen", "Yayımlanmış test · Salt okunur")}</li>
        <li>{t("Soort", "Tür")}: {quizKindLabel(quiz.settings?.kind ?? "QUIZ", t)}</li>
        {quiz.minimumScore != null ? <li>{t("Slaaggrens", "Geçme puanı")} {percent.format(quiz.minimumScore / 100)}</li> : null}
        <li>{t("Pogingen", "Deneme hakkı")}: {quiz.settings?.maxAttempts != null ? format(quiz.settings.maxAttempts) : t("onbeperkt", "sınırsız")}</li>
      </ul>
      {quiz.settings?.kind === "CROSSWORD" ? (
        <ol className="quiz-readonly">
          {quiz.questions.map((question, index) => question.type === "WORD" ? (
            <li key={index} className="quiz-card"><strong>{question.word}</strong> · {question.prompt}</li>
          ) : null)}
        </ol>
      ) : null}
      <ol className="quiz-readonly">
        {quiz.questions.map((question, index) => question.type === "WORD" ? null : (
          <li key={index} className="quiz-card">
            <h2>{question.prompt}</h2>
            <p className="form-hint">{typeLabel(quizQuestionType(question))}</p>
            {question.type === "OPEN"
              ? (question.modelAnswer ? <p>{t("Voorbeeldantwoord: ", "Örnek cevap: ")}{question.modelAnswer}</p> : null)
              : (
                <ol className="quiz-readonly-options">
                  {question.options.map((option, optionIndex) => {
                    const correct = question.type === "MULTIPLE" ? question.correctIndexes.includes(optionIndex) : question.correctIndex === optionIndex;
                    return <li key={optionIndex} data-correct={correct ? "true" : undefined}>
                      <span className="quiz-readonly-mark" aria-hidden="true">{correct ? "✓" : ""}</span>
                      {option}{correct ? <span className="visually-hidden">{t(" (juist)", " (doğru)")}</span> : null}
                    </li>;
                  })}
                </ol>
              )}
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
            "AI-concept geladen. Controleer elke vraag en de juiste antwoorden, pas aan waar nodig en sla daarna de quiz op.",
            "Yapay zekâ taslağı yüklendi. Her soruyu ve doğru cevapları kontrol edin, gerekirse düzenleyin ve ardından testi kaydedin.",
          )}
        </p>
      ) : null}
      <div className="form-field">
        <label htmlFor="quiz-kind">{t("Soort", "Tür")}</label>
        <select id="quiz-kind" value={kind} disabled={pending} aria-describedby="quiz-kind-help" onChange={(event) => {
          setKind(event.currentTarget.value as QuizKind);
          setNotice("");
          setError("");
        }}>
          {quizKinds.map((value) => <option key={value} value={value}>{quizKindLabel(value, t)}</option>)}
        </select>
        <small id="quiz-kind-help">{t(
          "Een quiz oefent één les. Een toets (tot 20 vragen) of examen (tot 40 vragen) gaat over meerdere lessen of de hele cursus en heeft altijd een slaaggrens. Een kruiswoordraadsel maak je met 3 tot 30 woorden en omschrijvingen; het rooster wordt automatisch gemaakt.",
          "Test tek bir dersi pekiştirir. Yazılı (en fazla 20 soru) veya sınav (en fazla 40 soru) birden fazla dersi ya da tüm kursu kapsar ve her zaman geçme puanı vardır. Bulmaca 3 ile 30 kelime ve açıklamadan oluşur; ızgara otomatik oluşturulur.",
        )}</small>
      </div>
      <div className="form-field">
        <label htmlFor="quiz-max-attempts">{t("Aantal pogingen", "Deneme hakkı")}</label>
        <input id="quiz-max-attempts" type="number" step={1} min={1} max={MAX_QUIZ_ATTEMPTS} value={maxAttempts}
          disabled={pending} aria-describedby="quiz-attempts-help" onChange={(event) => {
            setMaxAttempts(event.currentTarget.value);
            setNotice("");
            setError("");
          }} />
        <small id="quiz-attempts-help">{t("Laat leeg voor onbeperkt aantal pogingen.", "Sınırsız deneme için boş bırakın.")}</small>
      </div>
      <div className="form-field">
        <label htmlFor="quiz-minimum-score">{t("Slaaggrens (%)", "Geçme puanı (%)")}</label>
        <input id="quiz-minimum-score" type="number" step={1} min={1} max={100} value={minimumScore}
          disabled={pending} aria-describedby="quiz-minimum-help" onChange={(event) => {
            setMinimumScore(event.currentTarget.value);
            setNotice("");
            setError("");
          }} />
        <small id="quiz-minimum-help">{kind === "QUIZ" || kind === "CROSSWORD"
          ? t("Laat leeg als elke ingediende poging meetelt voor afronding.", "Her gönderimin tamamlanma olarak sayılması için boş bırakın.")
          : t("Verplicht voor een toets of examen.", "Yazılı veya sınav için zorunludur.")}</small>
      </div>
      {crossword ? words.map((entry, index) => (
        <fieldset className="quiz-card" key={`word-${entry.key}`} disabled={pending}>
          <legend>{t("Woord", "Kelime")} {format(index + 1)}</legend>
          <div className="form-field">
            <label htmlFor={`crossword-word-${entry.key}`}>{t("Woord (alleen letters)", "Kelime (yalnızca harf)")}</label>
            <input id={`crossword-word-${entry.key}`} value={entry.word} maxLength={MAX_CROSSWORD_WORD_LENGTH} autoComplete="off"
              onChange={(event) => updateWord(entry.key, { word: event.currentTarget.value })} />
          </div>
          <div className="form-field">
            <label htmlFor={`crossword-clue-${entry.key}`}>{t("Omschrijving", "Açıklama")}</label>
            <input id={`crossword-clue-${entry.key}`} value={entry.clue} maxLength={300}
              onChange={(event) => updateWord(entry.key, { clue: event.currentTarget.value })} />
          </div>
          {words.length > MIN_CROSSWORD_WORDS ? (
            <div className="quiz-actions">
              <button type="button" className="secondary-action" onClick={() => {
                setNotice("");
                setWords((current) => current.filter(({ key }) => key !== entry.key));
              }}>{t("Verwijder woord", "Kelimeyi sil")} {format(index + 1)}</button>
            </div>
          ) : null}
        </fieldset>
      )) : questions.map((question, index) => (
        <fieldset className="quiz-card" key={question.key} disabled={pending}>
          <legend>{t("Vraag", "Soru")} {format(index + 1)}</legend>
          <div className="form-field">
            <label htmlFor={`quiz-prompt-${question.key}`}>{t("Vraagtekst", "Soru metni")}</label>
            <input id={`quiz-prompt-${question.key}`} value={question.prompt} onChange={(event) => {
              const prompt = event.currentTarget.value;
              updateQuestion(question.key, (current) => ({ ...current, prompt }));
            }} />
          </div>
          <div className="form-field">
            <label htmlFor={`quiz-type-${question.key}`}>{t("Vraagtype", "Soru tipi")}</label>
            <select id={`quiz-type-${question.key}`} value={question.type}
              onChange={(event) => {
                const type = event.currentTarget.value as QuizQuestionType;
                updateQuestion(question.key, (current) => changeType(current, type));
              }}>
              {(["SINGLE", "MULTIPLE", "TRUE_FALSE", "OPEN"] as const).map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}
            </select>
          </div>
          {question.type === "OPEN" ? (
            <div className="form-field">
              <label htmlFor={`quiz-model-${question.key}`}>{t("Voorbeeldantwoord voor de leraar (optioneel)", "Öğretmen için örnek cevap (isteğe bağlı)")}</label>
              <textarea id={`quiz-model-${question.key}`} rows={3} maxLength={MAX_QUIZ_MODEL_ANSWER_LENGTH} value={question.modelAnswer}
                onChange={(event) => {
                  const modelAnswer = event.currentTarget.value;
                  updateQuestion(question.key, (current) => ({ ...current, modelAnswer }));
                }} />
              <small>{t("Leerlingen typen zelf een antwoord. Jij of een collega kijkt het na; tot dan telt de poging nog niet als geslaagd.", "Öğrenciler cevabı kendileri yazar. Siz veya bir meslektaşınız değerlendirir; o zamana kadar deneme başarılı sayılmaz.")}</small>
            </div>
          ) : null}
          {question.type === "OPEN" ? null : question.options.map((option, optionIndex) => (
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
              {question.type === "MULTIPLE" ? (
                <label className="quiz-radio">
                  <input type="checkbox" checked={question.correct.includes(optionIndex)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      updateQuestion(question.key, (current) => ({
                        ...current,
                        correct: checked ? [...current.correct, optionIndex].sort((a, b) => a - b) : current.correct.filter((value) => value !== optionIndex),
                      }));
                    }} />
                  {t("Juist antwoord", "Doğru cevap")} {optionIndex + 1}
                </label>
              ) : (
                <label className="quiz-radio">
                  <input type="radio" name={`quiz-correct-${question.key}`}
                    checked={question.correct[0] === optionIndex}
                    onChange={() => updateQuestion(question.key, (current) => ({ ...current, correct: [optionIndex] }))} />
                  {t("Juist antwoord", "Doğru cevap")} {optionIndex + 1}
                </label>
              )}
              {question.type !== "TRUE_FALSE" && question.options.length > 2 ? (
                <button type="button" className="secondary-action" onClick={() =>
                  updateQuestion(question.key, (current) => removeOption(current, optionIndex))}>
                  {t("Verwijder optie", "Seçeneği sil")} {optionIndex + 1}
                </button>
              ) : null}
            </div>
          ))}
          <div className="quiz-actions">
            {question.type === "SINGLE" || question.type === "MULTIPLE" ? (
              <button type="button" className="secondary-action ui-action-with-icon" disabled={question.options.length >= MAX_QUIZ_OPTIONS}
                onClick={() => updateQuestion(question.key, (current) => ({ ...current, options: [...current.options, ""] }))}>
                <UiIcon name="plus" />{t("Optie toevoegen", "Seçenek ekle")}
              </button>
            ) : null}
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
        {crossword ? (
          <button type="button" className="secondary-action ui-action-with-icon" disabled={pending || words.length >= questionLimit}
            onClick={() => {
              const key = nextWordKey.current++;
              setNotice("");
              setWords((current) => [...current, { key, word: "", clue: "" }]);
            }}><UiIcon name="plus" />{t("Woord toevoegen", "Kelime ekle")}</button>
        ) : (
          <button type="button" className="secondary-action ui-action-with-icon" disabled={pending || questions.length >= questionLimit}
            onClick={() => {
              const question = blankQuestion(nextKey.current++);
              setNotice("");
              setQuestions((current) => [...current, question]);
            }}><UiIcon name="plus" />{t("Vraag toevoegen", "Soru ekle")}</button>
        )}
        <button type="submit" className="primary-action" disabled={pending}>{pending ? t("Opslaan…", "Kaydediliyor…") : t("Quiz opslaan", "Testi kaydet")}</button>
      </div>
    </form>
  );
}
