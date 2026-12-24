"use client";

import { useState } from "react";
import { KProgressBar, KResultCard } from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { quizXp, rankAfterQuiz } from "./ranking";

export type QuizState = { question: number; answers: Array<number | undefined>; score: number | null };
export const emptyQuiz: QuizState = { question: 0, answers: [], score: null };

export function QuizScreen({ state, best, language, onChange, onBest, onShowRanking }: {
  state: QuizState;
  best: number | null;
  language: InterfaceLanguage;
  onChange(state: QuizState): void;
  onBest(score: number): void;
  onShowRanking(): void;
}) {
  const t = interfaceText(language);
  const turkish = language === "tr";
  const [error, setError] = useState(false);
  const questions = [
    { text: t("Wat is het meervoud van \"kind\"?", "\"Çocuk\" kelimesinin çoğulu nedir?"), options: turkish ? ["çocukler", "çocuklar", "çocuklor"] : ["kinds", "kinderen", "kinden"], correct: 1 },
    { text: t("Hoeveel is 6 × 7?", "6 × 7 kaç eder?"), options: ["36", "42", "48"], correct: 1 },
    { text: t("Wat betekent het Turkse woord \"kitap\"?", "Hollandaca \"boek\" ne demektir?"), options: turkish ? ["kitap", "kalem", "okul"] : ["boek", "pen", "school"], correct: 0 },
  ];
  const question = questions[state.question]!;
  const answer = state.answers[state.question];
  const last = state.question === questions.length - 1;

  function next() {
    if (answer === undefined) {
      setError(true);
      return;
    }
    if (!last) {
      onChange({ ...state, question: state.question + 1 });
      return;
    }
    const score = questions.filter((item, index) => state.answers[index] === item.correct).length;
    onBest(Math.max(best ?? 0, score));
    onChange({ ...state, score });
  }

  function choose(option: number) {
    const answers = [...state.answers];
    answers[state.question] = option;
    setError(false);
    onChange({ ...state, answers });
  }

  const xp = quizXp(best);
  const place = rankAfterQuiz(best);
  return (
    <div className="learner-main">
      <div className="quiz-page quiz-screen">
        <header className="lesson-screen-header"><p className="k-eyebrow">{t("Quiz", "Test")}</p><h3 className="l-ph">{t("Even oefenen", "Kısa bir alıştırma")}</h3></header>
        {state.score === null ? (
          <div className="quiz-step">
            <div className="quiz-step-progress">
              <h4 className="as-h2" aria-live="polite">{t(`Vraag ${state.question + 1} van ${questions.length}`, `Soru ${state.question + 1} / ${questions.length}`)}</h4>
              <KProgressBar done={state.answers.filter((item) => item !== undefined).length} total={questions.length} label={t("Beantwoorde vragen", "Cevaplanan sorular")} language={language} />
            </div>
            <fieldset className="quiz-question" key={state.question}>
              <legend>{question.text}</legend>
              <div className="quiz-options">
                {question.options.map((option, index) => (
                  <label className="quiz-option" data-chosen={answer === index || undefined} key={option}>
                    <input className="quiz-option-input" type="radio" name={`question-${state.question}`} checked={answer === index} onChange={() => choose(index)} />
                    <span className="quiz-option-letter" aria-hidden="true">{"ABC"[index]}</span>
                    <span className="quiz-option-text">{option}</span>
                    <span className="quiz-option-check" aria-hidden="true">{answer === index ? <UiIcon name="check" /> : null}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {error ? <p role="alert" className="field-error">{t("Kies eerst een antwoord.", "Önce bir cevap seç.")}</p> : null}
            <div className="quiz-step-actions">
              {state.question > 0
                ? <button type="button" className="secondary-action ui-action-with-icon" onClick={() => { setError(false); onChange({ ...state, question: state.question - 1 }); }}><UiIcon name="previous" />{t("Vorige", "Önceki")}</button>
                : <span />}
              <button type="button" className="primary-action ui-action-with-icon" onClick={next}>{last ? t("Inleveren", "Gönder") : t("Volgende vraag", "Sonraki soru")}<UiIcon name="arrow" /></button>
            </div>
          </div>
        ) : (
          <div role="status">
            <KResultCard passed={state.score >= 2} score={state.score} total={questions.length} language={language} titleId="quiz-result"
              title={state.score === questions.length ? t("Alles goed!", "Hepsi doğru!") : t("Goed geprobeerd!", "İyi deneme!")}
              text={t(`Uw beste poging geeft ${xp} XP. Yusuf staat nu op plaats ${place}.`, `En iyi denemeniz ${xp} XP kazandırıyor. Yusuf şimdi ${place}. sırada.`)}
              actions={<>
                <button type="button" className="primary-action ui-action-with-icon" onClick={onShowRanking}><UiIcon name="trophy" />{t("Bekijk het scorebord", "Liderlik tablosuna bakın")}</button>
                <button type="button" className="secondary-action ui-action-with-icon" onClick={() => onChange(emptyQuiz)}><UiIcon name="refresh" />{t("Opnieuw proberen", "Tekrar dene")}</button>
              </>} />
          </div>
        )}
      </div>
    </div>
  );
}
