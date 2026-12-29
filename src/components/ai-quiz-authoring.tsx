"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { useInterfaceLanguage } from "@/components/interface-language";
import { QuizEditor } from "@/components/quiz-editor";
import {
  AI_QUIZ_MIN_QUESTIONS,
  aiQuizSourceLimit,
  parseAiQuizRequest,
  type AiQuizDifficulty,
  type AiQuizLanguage,
  type AiQuizSourceSummary,
} from "@/lib/ai-quiz-core";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import type { AuthorQuiz, QuizAddress } from "@/lib/quiz-author-core";
import { quizKinds, quizQuestionLimit, quizQuestionTypes, type AuthorQuizQuestion, type QuizKind, type QuizQuestionType } from "@/lib/quiz-core";
import { quizKindLabel } from "@/components/quiz-kind";
import { tenantFetch } from "@/lib/tenant-fetch";

export type AiQuizPanelProps = {
  available: boolean;
  reason: "ready" | "not_configured" | "disabled";
  sources: AiQuizSourceSummary[];
};

export type AiQuizDraft = { generationId: string; questions: AuthorQuizQuestion[]; kind: QuizKind };
type Draft = AiQuizDraft;

export function aiErrorText(code: string, t: ReturnType<typeof interfaceText>, subject: "quiz" | "task" | "course" = "quiz") {
  switch (code) {
    case "ai_disabled": return t("De AI-assistent is uitgeschakeld voor deze school.", "Yapay zekâ asistanı bu okul için devre dışı.");
    case "ai_not_configured": return t("De AI-koppeling is nog niet ingesteld op de server.", "Yapay zekâ bağlantısı sunucuda henüz ayarlanmadı.");
    case "ai_paused": return t("De AI-assistent is deze maand niet meer beschikbaar. Je kunt alles met de hand maken. Vragen? Neem contact op met de platformbeheerder.", "Yapay zekâ asistanı bu ay artık kullanılamıyor. Her şeyi elle hazırlayabilirsiniz. Sorularınız için platform yöneticisine başvurun.");
    case "ai_too_large": return t("Dit voorstel is te groot voor wat er deze maand nog over is. Kies minder lessen of vragen, of maak het met de hand.", "Bu öneri, bu ay kalan kullanım için çok büyük. Daha az ders veya soru seçin ya da elle hazırlayın.");
    case "ai_daily_limit": return t("Je hebt het maximum aantal AI-generaties voor vandaag bereikt.", "Bugün için en fazla yapay zekâ üretim sayısına ulaştınız.");
    case "ai_source_too_large": return t("De gekozen lessen zijn te groot. Kies minder lessen.", "Seçilen dersler çok büyük. Daha az ders seçin.");
    case "ai_source_unavailable": return t("Een gekozen les heeft geen bruikbare inhoud meer. Vernieuw de pagina.", "Seçilen bir dersin kullanılabilir içeriği yok. Sayfayı yenileyin.");
    case "ai_refused": return subject === "course"
      ? t("De AI kon hiermee geen cursus maken. Pas het onderwerp of het document aan.", "Yapay zekâ bununla kurs oluşturamadı. Konuyu veya belgeyi değiştirin.")
      : subject === "task"
      ? t("De AI kon met deze inhoud geen taak maken. Kies andere lessen.", "Yapay zekâ bu içerikle görev oluşturamadı. Başka dersler seçin.")
      : t("De AI kon met deze inhoud geen quiz maken. Kies andere lessen.", "Yapay zekâ bu içerikle test oluşturamadı. Başka dersler seçin.");
    case "ai_invalid_output": return t("Het AI-concept was onbruikbaar. Probeer het opnieuw.", "Yapay zekâ taslağı kullanılamadı. Tekrar deneyin.");
    case "published_course_structure_locked": return subject === "task"
      ? t("Deze cursus is gepubliceerd. De taak is vergrendeld.", "Bu kurs yayımlandı. Görev kilitlendi.")
      : t("Deze cursus is gepubliceerd. De quiz is vergrendeld.", "Bu kurs yayımlandı. Test kilitlendi.");
    default: return t("De AI is nu niet bereikbaar. Probeer het later opnieuw.", "Yapay zekâya şu anda ulaşılamıyor. Daha sonra tekrar deneyin.");
  }
}

function AiQuizPanel({ panel, address, onDraft, interfaceLanguage, initialKind }: {
  panel: AiQuizPanelProps;
  address: QuizAddress;
  onDraft(draft: Draft): void;
  interfaceLanguage: InterfaceLanguage;
  initialKind: QuizKind;
}) {
  const t = interfaceText(interfaceLanguage);
  const router = useRouter();
  const usable = panel.sources.filter((source) => source.kind !== "unsupported");
  const [kind, setKind] = useState<QuizKind>(initialKind);
  const maxSources = aiQuizSourceLimit(kind);
  const maxQuestions = quizQuestionLimit(kind);
  const [selected, setSelected] = useState<string[]>(() => usable.slice(0, aiQuizSourceLimit(initialKind)).map(({ id }) => id));
  const [questionCount, setQuestionCount] = useState("10");
  const [difficulty, setDifficulty] = useState<AiQuizDifficulty>("medium");
  const [language, setLanguage] = useState<AiQuizLanguage>(interfaceLanguage);
  const [questionTypes, setQuestionTypes] = useState<QuizQuestionType[]>(["SINGLE"]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const typeLabels: Record<Exclude<QuizQuestionType, "WORD">, string> = {
    SINGLE: t("Eén juist antwoord", "Tek doğru cevap"),
    MULTIPLE: t("Meerdere juiste antwoorden", "Birden fazla doğru cevap"),
    TRUE_FALSE: t("Waar of onwaar", "Doğru veya yanlış"),
    OPEN: t("Open vraag (nakijken door leraar)", "Açık uçlu soru (öğretmen değerlendirir)"),
  };

  if (!panel.available) {
    return (
      <p className="ai-quiz-unavailable">
        {panel.reason === "not_configured"
          ? t("Quiz maken met AI is nog niet beschikbaar: de AI-koppeling is niet ingesteld op de server.", "Yapay zekâ ile test oluşturma henüz kullanılamıyor: yapay zekâ bağlantısı sunucuda ayarlanmadı.")
          : t("Quiz maken met AI is uitgeschakeld. Alleen de platformbeheerder kan dit voor de school aanzetten.", "Yapay zekâ ile test oluşturma devre dışı. Bunu okul için yalnızca platform yöneticisi açabilir.")}
      </p>
    );
  }

  if (usable.length === 0) {
    return (
      <p className="ai-quiz-unavailable">
        {t("Deze cursus heeft nog geen tekst- of pdf-lessen waaruit de AI een quiz kan maken.", "Bu kursta yapay zekânın test oluşturabileceği metin veya PDF dersi henüz yok.")}
      </p>
    );
  }

  function toggle(id: string, checked: boolean) {
    setError("");
    setSelected((current) => checked ? [...current, id] : current.filter((value) => value !== id));
  }

  function toggleType(type: QuizQuestionType, checked: boolean) {
    setError("");
    setQuestionTypes((current) => checked ? quizQuestionTypes.filter((value) => value === type || current.includes(value)) : current.filter((value) => value !== type));
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (kind !== "CROSSWORD" && questionTypes.length === 0) {
      setError(t("Kies minstens één vraagtype.", "En az bir soru türü seçin."));
      return;
    }
    const request = parseAiQuizRequest({
      sourceLessonIds: selected,
      questionCount: Number(questionCount),
      difficulty,
      language,
      ...(kind === "CROSSWORD" ? {} : { questionTypes }),
      ...(kind === "QUIZ" ? {} : { kind }),
    });
    if (!request) {
      setError(t(
        kind === "CROSSWORD"
          ? `Kies 1 tot ${maxSources} lessen en ${AI_QUIZ_MIN_QUESTIONS} tot ${maxQuestions} woorden.`
          : `Kies 1 tot ${maxSources} lessen en ${AI_QUIZ_MIN_QUESTIONS} tot ${maxQuestions} vragen.`,
        kind === "CROSSWORD"
          ? `1 ile ${maxSources} arasında ders ve ${AI_QUIZ_MIN_QUESTIONS} ile ${maxQuestions} arasında kelime seçin.`
          : `1 ile ${maxSources} arasında ders ve ${AI_QUIZ_MIN_QUESTIONS} ile ${maxQuestions} arasında soru seçin.`,
      ));
      return;
    }
    setError("");
    setPending(true);
    try {
      const response = await tenantFetch(`/api/organizations/courses/${address.courseId}/quizzes/${address.lessonId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const body = await response.json().catch(() => ({})) as { error?: string; generationId?: string; questions?: AuthorQuizQuestion[] };
      if (!response.ok || !body.generationId || !body.questions) {
        setError(aiErrorText(body.error ?? "", t));
        return;
      }
      onDraft({ generationId: body.generationId, questions: body.questions, kind });
    } catch {
      setError(aiErrorText("", t));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="ai-quiz-form" onSubmit={generate} noValidate>
      <div className="form-field">
        <label htmlFor="ai-quiz-kind">{t("Wat wil je maken?", "Ne oluşturmak istiyorsun?")}</label>
        <CourseBuilderSelect id="ai-quiz-kind" value={kind} disabled={pending}
          options={quizKinds.map((value) => ({ value, label: quizKindLabel(value, t) }))}
          onValueChange={(next) => {
            setKind(next);
            setError("");
            if ((next === "TEST" || next === "EXAM") && kind !== "TEST" && kind !== "EXAM") {
              // A toets or examen usually covers more lessons: select every usable lesson up to the limit.
              setSelected(usable.slice(0, aiQuizSourceLimit(next)).map(({ id }) => id));
            } else {
              setSelected((current) => current.slice(0, aiQuizSourceLimit(next)));
            }
            setQuestionCount((current) => String(Math.min(Number(current) || 10, quizQuestionLimit(next))));
          }} />
      </div>
      <fieldset disabled={pending}>
        <legend>{t("Lessen als bron", "Kaynak dersler")}</legend>
        <ul className="ai-quiz-sources">
          {panel.sources.map((source) => {
            const unsupported = source.kind === "unsupported";
            const checked = selected.includes(source.id);
            return (
              <li key={source.id}>
                <label>
                  <input type="checkbox" checked={checked} disabled={unsupported || (!checked && selected.length >= maxSources)}
                    onChange={(event) => toggle(source.id, event.currentTarget.checked)} />
                  <span>{source.title}</span>
                  <small>
                    {source.moduleTitle} · {source.kind === "pdf" ? "PDF" : source.kind === "text" ? t("Tekst", "Metin")
                      : t("niet bruikbaar (alleen tekst en pdf)", "kullanılamaz (yalnızca metin ve PDF)")}
                  </small>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      {kind === "CROSSWORD" ? null : <fieldset disabled={pending}>
        <legend>{t("Vraagtypen", "Soru türleri")}</legend>
        <ul className="ai-quiz-sources">
          {quizQuestionTypes.map((type) => (
            <li key={type}>
              <label>
                <input type="checkbox" checked={questionTypes.includes(type)}
                  onChange={(event) => toggleType(type, event.currentTarget.checked)} />
                <span>{typeLabels[type as Exclude<QuizQuestionType, "WORD">]}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>}
      <div className="ai-quiz-options">
        <div className="form-field">
          <label htmlFor="ai-quiz-count">{kind === "CROSSWORD" ? t("Aantal woorden", "Kelime sayısı") : t("Aantal vragen", "Soru sayısı")}</label>
          <input id="ai-quiz-count" type="number" min={AI_QUIZ_MIN_QUESTIONS} max={maxQuestions} step={1}
            value={questionCount} disabled={pending} onChange={(event) => setQuestionCount(event.currentTarget.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="ai-quiz-difficulty">{t("Moeilijkheid", "Zorluk")}</label>
          <CourseBuilderSelect id="ai-quiz-difficulty" value={difficulty} disabled={pending} onValueChange={setDifficulty}
            options={[
              { value: "easy", label: t("Eenvoudig", "Kolay") },
              { value: "medium", label: t("Gemiddeld", "Orta") },
              { value: "hard", label: t("Moeilijk", "Zor") },
            ]} />
        </div>
        <div className="form-field">
          <label htmlFor="ai-quiz-language">{t("Taal van de quiz", "Testin dili")}</label>
          <CourseBuilderSelect id="ai-quiz-language" value={language} disabled={pending} onValueChange={setLanguage}
            options={[{ value: "nl", label: "Nederlands" }, { value: "tr", label: "Türkçe" }]} />
        </div>
      </div>
      <p className="ai-quiz-help">
        {t(
          "Alleen de inhoud van de gekozen lessen gaat naar de AI. Het concept vervangt de vragen in de editor hieronder; niets wordt opgeslagen tot jij op Quiz opslaan klikt.",
          "Yalnızca seçilen derslerin içeriği yapay zekâya gönderilir. Taslak aşağıdaki düzenleyicideki soruların yerini alır; siz Testi kaydet'e tıklayana kadar hiçbir şey kaydedilmez.",
        )}
      </p>
      {error ? <p className="error-message" role="alert">{error}</p> : null}
      <p className="ai-quiz-status" role="status">
        {pending ? t("De AI maakt een concept… Dit kan tot een minuut duren.", "Yapay zekâ bir taslak hazırlıyor… Bu bir dakika kadar sürebilir.") : ""}
      </p>
      <div>
        <button type="submit" className="primary-action" disabled={pending}>
          {pending ? t("Bezig…", "Hazırlanıyor…") : t("Concept maken", "Taslak oluştur")}
        </button>
      </div>
    </form>
  );
}

export function AiQuizAuthoring({ address, quiz, panel, initialDraft = null }: {
  address: QuizAddress;
  quiz: AuthorQuiz;
  panel: AiQuizPanelProps;
  /** v1.6.1: a proposal opened from the AI-werkplek. */
  initialDraft?: AiQuizDraft | null;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [draft, setDraft] = useState<Draft | null>(initialDraft);

  return (
    <>
      {quiz.editable ? (
        <details className="ai-quiz-panel" open={panel.available && quiz.questions.length === 0 && !initialDraft ? true : undefined}>
          <summary>{t("Quiz, toets, examen of kruiswoordraadsel maken met AI", "Yapay zekâ ile test, yazılı, sınav veya bulmaca oluştur")}</summary>
          <AiQuizPanel panel={panel} address={address} onDraft={setDraft} interfaceLanguage={language} initialKind={quiz.settings?.kind ?? "QUIZ"} />
        </details>
      ) : null}
      <QuizEditor
        key={draft?.generationId ?? "saved"}
        address={address}
        quiz={draft ? { ...quiz, questions: draft.questions, settings: { kind: draft.kind, maxAttempts: quiz.settings?.maxAttempts ?? null } } : quiz}
        aiGenerationId={draft?.generationId ?? null}
      />
    </>
  );
}
