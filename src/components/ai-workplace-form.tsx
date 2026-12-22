"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { AiCourseCreator } from "@/components/ai-course-creator";
import { aiErrorText } from "@/components/ai-quiz-authoring";
import { useInterfaceLanguage } from "@/components/interface-language";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { AI_QUIZ_MIN_QUESTIONS, parseAiQuizRequest, type AiQuizDifficulty, type AiQuizLanguage } from "@/lib/ai-quiz-core";
import { parseAiTaskRequest } from "@/lib/ai-task-core";
import {
  aiProposalEndpoint,
  aiProposalHref,
  aiTargetType,
  aiWorkplaceCoursesFor,
  aiWorkplaceSourceLimit,
  type AiWorkplaceCourse,
  type AiWorkplaceKind,
} from "@/lib/ai-workplace-core";
import { interfaceText } from "@/lib/interface-language";
import { quizQuestionLimit, quizQuestionTypes, type QuizQuestionType } from "@/lib/quiz-core";
import { tenantFetch } from "@/lib/tenant-fetch";

type Tile = { kind: Exclude<AiWorkplaceKind, "EXAM">; icon: UiIconName; title: string; text: string };

export type AiWorkplacePreset = { kind: AiWorkplaceKind | null; courseId: string | null; lessonId: string | null };

/** v1.6.1 AI-werkplek, tab Maken (mockup 22-12-2026, rij 1). */
export function AiWorkplaceForm({ courses, preset }: { courses: AiWorkplaceCourse[]; preset: AiWorkplacePreset }) {
  const interfaceLanguage = useInterfaceLanguage();
  const t = interfaceText(interfaceLanguage);
  const router = useRouter();
  const tiles: Tile[] = [
    { kind: "QUIZ", icon: "quiz", title: t("Quiz", "Test"), text: t("Meerkeuze, juist/fout en open vragen uit een of meer lessen.", "Bir veya daha fazla dersten çoktan seçmeli, doğru/yanlış ve açık uçlu sorular.") },
    { kind: "TASK", icon: "pencil", title: t("Opdracht", "Ödev"), text: t("Een opdracht met wat de leerling moet doen en hoe jij nakijkt.", "Öğrencinin ne yapacağını ve nasıl değerlendireceğini içeren bir ödev.") },
    { kind: "TEST", icon: "trophy", title: t("Toets of examen", "Yazılı veya sınav"), text: t("Uit tot 30 lessen, met een slaaggrens.", "En fazla 30 dersten, geçme notuyla.") },
    { kind: "CROSSWORD", icon: "puzzle", title: t("Kruiswoord", "Bulmaca"), text: t("Woorden met omschrijvingen; het raster maakt Kademe zelf.", "Açıklamalı kelimeler; ızgarayı Kademe kendisi oluşturur.") },
    { kind: "COURSE", icon: "layers", title: t("Cursusopzet", "Kurs taslağı"), text: t("Modules en lessen voor een nieuwe cursus in concept.", "Taslak olarak yeni bir kurs için modüller ve dersler.") },
  ];
  const presetKind = preset.kind === "EXAM" ? "TEST" : preset.kind;
  const [tile, setTile] = useState<Tile["kind"]>(presetKind ?? "QUIZ");
  const [examKind, setExamKind] = useState<"TEST" | "EXAM">(preset.kind === "EXAM" ? "EXAM" : "TEST");
  const kind: AiWorkplaceKind = tile === "TEST" ? examKind : tile;
  const target = aiTargetType(kind);
  const available = useMemo(() => aiWorkplaceCoursesFor(kind, courses), [kind, courses]);
  const [courseId, setCourseId] = useState(() => (courses.find(({ id }) => id === preset.courseId) ?? courses[0])?.id ?? "");
  const course = available.find(({ id }) => id === courseId) ?? available[0] ?? null;
  const targets = course?.lessons.filter((lesson) => lesson.type === target) ?? [];
  const sources = course?.lessons.filter((lesson) => lesson.type === "SOURCE") ?? [];
  const [lessonId, setLessonId] = useState(preset.lessonId ?? "");
  const targetLesson = targets.find(({ id }) => id === lessonId) ?? targets.find(({ filled }) => !filled) ?? targets[0] ?? null;
  const maxSources = aiWorkplaceSourceLimit(kind);
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = selected.filter((id) => sources.some((source) => source.id === id && source.source !== "unsupported"));
  const [questionCount, setQuestionCount] = useState("8");
  const [difficulty, setDifficulty] = useState<AiQuizDifficulty>("medium");
  const [language, setLanguage] = useState<AiQuizLanguage>(interfaceLanguage);
  const [questionTypes, setQuestionTypes] = useState<QuizQuestionType[]>(["SINGLE", "TRUE_FALSE"]);
  const [focus, setFocus] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const typeLabels: Record<Exclude<QuizQuestionType, "WORD">, string> = {
    SINGLE: t("Meerkeuze", "Çoktan seçmeli"),
    MULTIPLE: t("Meerdere juiste antwoorden", "Birden fazla doğru cevap"),
    TRUE_FALSE: t("Juist of fout", "Doğru veya yanlış"),
    OPEN: t("Open vraag", "Açık uçlu soru"),
  };
  const quizKind = kind === "TASK" || kind === "COURSE" ? "QUIZ" : kind;
  const builderName = kind === "TASK" ? t("de opdrachtbouwer", "ödev düzenleyicisini") : t("de quizbouwer", "test düzenleyicisini");

  function chooseTile(next: Tile["kind"]) {
    setTile(next);
    setError("");
    setSelected((current) => current.slice(0, aiWorkplaceSourceLimit(next === "TEST" ? "TEST" : next)));
  }

  function toggle(id: string, checked: boolean) {
    setError("");
    setSelected((current) => checked ? [...current.filter((value) => value !== id), id].slice(0, maxSources) : current.filter((value) => value !== id));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !course || !targetLesson) return;
    const body = kind === "TASK"
      ? parseAiTaskRequest({ sourceLessonIds: chosen, difficulty, language, focus: focus.trim() || null })
      : parseAiQuizRequest({
        sourceLessonIds: chosen,
        questionCount: Number(questionCount),
        difficulty,
        language,
        ...(kind === "CROSSWORD" ? {} : { questionTypes }),
        ...(kind === "QUIZ" ? {} : { kind }),
      });
    if (!body) {
      setError(chosen.length === 0
        ? t("Kies minstens één les waaruit de AI mag maken.", "Yapay zekânın kullanacağı en az bir ders seçin.")
        : t(`Kies tussen ${AI_QUIZ_MIN_QUESTIONS} en ${quizQuestionLimit(quizKind)} vragen en minstens één soort vraag.`,
          `${AI_QUIZ_MIN_QUESTIONS} ile ${quizQuestionLimit(quizKind)} arasında soru ve en az bir soru türü seçin.`));
      return;
    }
    setError("");
    setPending(true);
    try {
      const response = await tenantFetch(aiProposalEndpoint(kind, course.id, targetLesson.id), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const result = await response.json().catch(() => ({})) as { generationId?: string; error?: string };
      if (!response.ok || !result.generationId) {
        setError(aiErrorText(result.error ?? "", t, kind === "TASK" ? "task" : "quiz"));
        setPending(false);
        return;
      }
      // Review happens in the normal builder of the lesson, with the proposal loaded.
      router.push(aiProposalHref({ id: result.generationId, kind, courseId: course.id, lessonId: targetLesson.id }) ?? "/admin/ai?tab=eerder");
    } catch {
      setError(aiErrorText("", t, kind === "TASK" ? "task" : "quiz"));
      setPending(false);
    }
  }

  return (
    <div className="ai-workplace-make">
      <fieldset className="ai-workplace-kinds" disabled={pending}>
        <legend><h2>{t("Wat wil je maken?", "Ne oluşturmak istiyorsun?")}</h2></legend>
        <div className="ai-workplace-tiles">
          {tiles.map((item) => (
            <label key={item.kind} className="ai-workplace-tile" data-selected={tile === item.kind || undefined}>
              <input type="radio" name="ai-kind" value={item.kind} checked={tile === item.kind} onChange={() => chooseTile(item.kind)} />
              <UiIcon name={item.icon} />
              <span className="ai-workplace-tile-title">{item.title}</span>
              <span className="ai-workplace-tile-text">{item.text}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "COURSE" ? (
        <div id="ai-course">
          <AiCourseCreator availability={{ available: true, reason: "ready" }} variant="plain" />
        </div>
      ) : !course || !targetLesson ? (
        <div className="k-card ai-workplace-empty">
          <h2>{t("Nog geen cursus om in te werken", "Henüz çalışılacak kurs yok")}</h2>
          <p className="k-muted">{target === "TASK"
            ? t("De AI zet een opdracht in een opdrachtles van een cursus in concept. Maak eerst zo'n les aan, met minstens één tekst- of pdf-les als bron.",
              "Yapay zekâ ödevi taslak bir kursun ödev dersine koyar. Önce kaynak olarak en az bir metin veya PDF dersi olan böyle bir ders oluşturun.")
            : t("De AI zet een quiz in een quizles van een cursus in concept. Maak eerst zo'n les aan, met minstens één tekst- of pdf-les als bron.",
              "Yapay zekâ testi taslak bir kursun test dersine koyar. Önce kaynak olarak en az bir metin veya PDF dersi olan böyle bir ders oluşturun.")}</p>
          <p><Link className="secondary-action ui-action-with-icon" href="/admin/courses"><UiIcon name="book" />{t("Naar Cursussen", "Kurslara git")}</Link></p>
        </div>
      ) : (
        <form className="ai-workplace-form" onSubmit={submit} noValidate>
          <fieldset disabled={pending} className="k-card ai-workplace-step">
            <legend><h2>{t("Waaruit maak je het?", "Neyden oluşturuyorsun?")}</h2></legend>
            {tile === "TEST" ? (
              <div className="form-field">
                <label htmlFor="ai-exam-kind">{t("Soort", "Tür")}</label>
                <select id="ai-exam-kind" value={examKind} onChange={(event) => setExamKind(event.currentTarget.value as "TEST" | "EXAM")}>
                  <option value="TEST">{t("Toets", "Yazılı")}</option>
                  <option value="EXAM">{t("Examen", "Sınav")}</option>
                </select>
              </div>
            ) : null}
            <div className="ai-workplace-pair">
              <div className="form-field">
                <label htmlFor="ai-course">{t("Cursus", "Kurs")}</label>
                <select id="ai-course" value={course.id} onChange={(event) => { setCourseId(event.currentTarget.value); setLessonId(""); setSelected([]); }}>
                  {available.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="ai-target">{target === "TASK" ? t("In welke opdrachtles?", "Hangi ödev dersine?") : t("In welke quizles?", "Hangi test dersine?")}</label>
                <select id="ai-target" value={targetLesson.id} aria-describedby="ai-target-hint" onChange={(event) => setLessonId(event.currentTarget.value)}>
                  {targets.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {lesson.moduleTitle} · {lesson.title}{lesson.filled ? t(" (heeft al inhoud)", " (zaten içeriği var)") : ""}
                    </option>
                  ))}
                </select>
                <small id="ai-target-hint" className="k-muted">{targetLesson.filled
                  ? t("Het voorstel komt in de bouwer van deze les. Pas als jij opslaat, vervangt het wat er nu staat.", "Öneri bu dersin düzenleyicisine gelir. Yalnızca siz kaydettiğinizde mevcut içeriğin yerini alır.")
                  : t("Het voorstel komt in de bouwer van deze les. Niets wordt opgeslagen voor jij het nakijkt.", "Öneri bu dersin düzenleyicisine gelir. Siz kontrol etmeden hiçbir şey kaydedilmez.")}</small>
              </div>
            </div>
            <fieldset className="ai-workplace-sources">
              <legend>{t(`Uit welke lessen? (tot ${maxSources})`, `Hangi derslerden? (en fazla ${maxSources})`)}</legend>
              <ul>
                {sources.map((source) => {
                  const unusable = source.source === "unsupported";
                  const checked = chosen.includes(source.id);
                  return (
                    <li key={source.id}>
                      <label>
                        <input type="checkbox" checked={checked} disabled={unusable || (!checked && chosen.length >= maxSources)}
                          onChange={(event) => toggle(source.id, event.currentTarget.checked)} />
                        <span>{source.title}</span>
                        <small className="k-muted">{source.moduleTitle} · {unusable ? t("niet bruikbaar (alleen tekst en pdf)", "kullanılamaz (yalnızca metin ve PDF)")
                          : source.source === "pdf" ? "PDF" : t("Tekst", "Metin")}</small>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <p className="k-muted" role="status">{t(`${chosen.length} ${chosen.length === 1 ? "les" : "lessen"} gekozen.`, `${chosen.length} ders seçildi.`)}</p>
            </fieldset>
          </fieldset>

          <fieldset disabled={pending} className="k-card ai-workplace-step">
            <legend><h2>{t("Hoe moet het worden?", "Nasıl olmalı?")}</h2></legend>
            <div className="ai-workplace-options">
              {kind === "TASK" ? null : (
                <div className="form-field">
                  <label htmlFor="ai-count">{kind === "CROSSWORD" ? t("Aantal woorden", "Kelime sayısı") : t("Aantal vragen", "Soru sayısı")}</label>
                  <input id="ai-count" type="number" inputMode="numeric" min={AI_QUIZ_MIN_QUESTIONS} max={quizQuestionLimit(quizKind)} step={1}
                    value={questionCount} onChange={(event) => setQuestionCount(event.currentTarget.value)} />
                </div>
              )}
              <div className="form-field">
                <label htmlFor="ai-difficulty">{t("Moeilijkheid", "Zorluk")}</label>
                <select id="ai-difficulty" value={difficulty} onChange={(event) => setDifficulty(event.currentTarget.value as AiQuizDifficulty)}>
                  <option value="easy">{t("Eenvoudig", "Kolay")}</option>
                  <option value="medium">{t("Gemiddeld", "Orta")}</option>
                  <option value="hard">{t("Moeilijk", "Zor")}</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="ai-language">{t("Taal", "Dil")}</label>
                <select id="ai-language" value={language} onChange={(event) => setLanguage(event.currentTarget.value as AiQuizLanguage)}>
                  <option value="nl">Nederlands</option>
                  <option value="tr">Türkçe</option>
                </select>
              </div>
            </div>
            {kind === "TASK" ? (
              <div className="form-field">
                <label htmlFor="ai-focus">{t("Extra wens (mag leeg)", "Ek istek (boş bırakılabilir)")}</label>
                <textarea id="ai-focus" rows={2} maxLength={500} value={focus} onChange={(event) => setFocus(event.currentTarget.value)}
                  placeholder={t("Bijvoorbeeld: laat de leerling een kaart tekenen.", "Örneğin: öğrenci bir harita çizsin.")} />
              </div>
            ) : kind === "CROSSWORD" ? null : (
              <fieldset className="ai-workplace-types">
                <legend>{t("Soorten vragen", "Soru türleri")}</legend>
                <ul>
                  {quizQuestionTypes.filter((type) => type !== "WORD").map((type) => (
                    <li key={type}>
                      <label>
                        <input type="checkbox" checked={questionTypes.includes(type)} onChange={(event) => setQuestionTypes((current) => event.currentTarget.checked
                          ? quizQuestionTypes.filter((value) => value === type || current.includes(value))
                          : current.filter((value) => value !== type))} />
                        <span>{typeLabels[type as Exclude<QuizQuestionType, "WORD">]}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
          </fieldset>

          {error ? <p className="error-message" role="alert">{error}</p> : null}
          <p className="ai-workplace-progress" role="status">{pending
            ? t("Het voorstel wordt gemaakt. Dat duurt meestal minder dan een halve minuut.", "Öneri hazırlanıyor. Bu genellikle yarım dakikadan kısa sürer.") : ""}</p>
          <div className="ai-workplace-actions">
            <button type="submit" className="primary-action ui-action-with-icon" disabled={pending}>
              <UiIcon name="sparkle" />{pending ? t("Bezig…", "Hazırlanıyor…") : t("Voorstel maken", "Öneri oluştur")}
            </button>
            <p className="k-muted">
              {t("Liever zelf maken?", "Kendin mi yapmak istersin?")}{" "}
              <Link href={`/admin/courses/${course.id}/${kind === "TASK" ? "tasks" : "quizzes"}/${targetLesson.id}`}>
                {t(`Open ${builderName}`, `${builderName} aç`)}
              </Link>
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
