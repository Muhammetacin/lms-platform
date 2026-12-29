"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { aiErrorText } from "@/components/ai-quiz-authoring";
import { useInterfaceLanguage } from "@/components/interface-language";
import {
  AI_COURSE_AUDIENCE_MAX_CHARACTERS,
  AI_COURSE_GOALS_MAX_CHARACTERS,
  AI_COURSE_MAX_LESSONS_PER_MODULE,
  AI_COURSE_MAX_MODULES,
  AI_COURSE_MAX_PDF_BYTES,
  AI_COURSE_TOPIC_MAX_CHARACTERS,
  type AiCourseOutline,
} from "@/lib/ai-course-core";
import type { AiQuizLanguage } from "@/lib/ai-quiz-core";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";
import { FilePicker } from "@/components/file-picker";

export type AiAvailability = { available: boolean; reason: "ready" | "not_configured" | "disabled" };

export type AiCourseDraft = { generationId: string; course: AiCourseOutline };
type Draft = AiCourseDraft;

function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function inRange(value: string, max: number) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= max ? number : null;
}

/**
 * variant "plain" (v1.6.1): inside the AI-werkplek, without the fold-out panel.
 * initialDraft: an earlier proposal opened from "Eerder gemaakt".
 */
export function AiCourseCreator({ availability, variant = "panel", initialDraft = null }: {
  availability: AiAvailability;
  variant?: "panel" | "plain";
  initialDraft?: AiCourseDraft | null;
}) {
  const interfaceLanguage = useInterfaceLanguage();
  const t = interfaceText(interfaceLanguage);
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState("");
  const [goals, setGoals] = useState("");
  const [moduleCount, setModuleCount] = useState("3");
  const [lessonsPerModule, setLessonsPerModule] = useState("3");
  const [language, setLanguage] = useState<AiQuizLanguage>(interfaceLanguage);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState<"generate" | "create" | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(initialDraft);

  async function send(path: string, body: unknown) {
    const response = await tenantFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status === 401) {
      router.replace("/login");
      return null;
    }
    return { response, body: await response.json().catch(() => ({})) as Record<string, unknown> };
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const modules = inRange(moduleCount, AI_COURSE_MAX_MODULES);
    const lessons = inRange(lessonsPerModule, AI_COURSE_MAX_LESSONS_PER_MODULE);
    if ([...topic.trim()].length < 2 || !modules || !lessons) {
      setError(t(
        `Vul een onderwerp in en kies 1 tot ${AI_COURSE_MAX_MODULES} modules met 1 tot ${AI_COURSE_MAX_LESSONS_PER_MODULE} lessen.`,
        `Bir konu girin ve 1 ile ${AI_COURSE_MAX_LESSONS_PER_MODULE} ders içeren 1 ile ${AI_COURSE_MAX_MODULES} arasında modül seçin.`,
      ));
      return;
    }
    if (file && (file.size > AI_COURSE_MAX_PDF_BYTES || !file.name.toLowerCase().endsWith(".pdf"))) {
      setError(t("Kies een pdf-bestand van hoogstens 7 MB.", "En fazla 7 MB boyutunda bir PDF dosyası seçin."));
      return;
    }
    setError("");
    setPending("generate");
    try {
      const result = await send("/api/organizations/ai-courses", {
        topic,
        audience,
        goals,
        moduleCount: modules,
        lessonsPerModule: lessons,
        language,
        ...(file ? { document: { name: file.name, data: await readBase64(file) } } : {}),
      });
      if (!result) return;
      const { generationId, course } = result.body as { generationId?: string; course?: AiCourseOutline };
      if (!result.response.ok || !generationId || !course) {
        setError(result.body.error === "invalid_ai_course_request"
          ? t("Controleer de velden. Een document moet een geldige pdf van hoogstens 7 MB zijn.", "Alanları kontrol edin. Belge en fazla 7 MB boyutunda geçerli bir PDF olmalıdır.")
          : aiErrorText(String(result.body.error ?? ""), t, "course"));
        return;
      }
      setDraft({ generationId, course });
    } catch {
      setError(aiErrorText("", t, "course"));
    } finally {
      setPending(null);
    }
  }

  async function create() {
    if (!draft || pending) return;
    setError("");
    setPending("create");
    try {
      const result = await send(`/api/organizations/ai-generations/${draft.generationId}/course`, {});
      if (!result) return;
      const courseId = result.body.courseId;
      if (!result.response.ok || typeof courseId !== "string") {
        setError(t("De cursus kon niet worden aangemaakt. Maak een nieuw concept.", "Kurs oluşturulamadı. Yeni bir taslak oluşturun."));
        return;
      }
      router.push(`/admin/courses/${courseId}`);
    } catch {
      setError(t("De cursus kon niet worden aangemaakt. Probeer het opnieuw.", "Kurs oluşturulamadı. Tekrar deneyin."));
      setPending(null);
    }
  }

  if (!availability.available) {
    return (
      <details className="ai-quiz-panel">
        <summary>{t("Cursus maken met AI", "Yapay zekâ ile kurs oluştur")}</summary>
        <p className="ai-quiz-unavailable">
          {availability.reason === "not_configured"
            ? t("Cursus maken met AI is nog niet beschikbaar: de AI-koppeling is niet ingesteld op de server.", "Yapay zekâ ile kurs oluşturma henüz kullanılamıyor: yapay zekâ bağlantısı sunucuda ayarlanmadı.")
            : t("Cursus maken met AI is uitgeschakeld. Alleen de platformbeheerder kan dit voor de school aanzetten.", "Yapay zekâ ile kurs oluşturma devre dışı. Bunu okul için yalnızca platform yöneticisi açabilir.")}
        </p>
      </details>
    );
  }

  const content = (
    <>
      <form className="ai-quiz-form" onSubmit={generate} noValidate>
        <fieldset disabled={pending !== null}>
          <div className="form-field">
            <label htmlFor="ai-course-topic">{t("Onderwerp", "Konu")}</label>
            <input id="ai-course-topic" value={topic} maxLength={AI_COURSE_TOPIC_MAX_CHARACTERS} required
              placeholder={t("Bijvoorbeeld: de waterkringloop", "Örneğin: su döngüsü")}
              onChange={(event) => { setError(""); setTopic(event.currentTarget.value); }} />
          </div>
          <div className="form-field">
            <label htmlFor="ai-course-audience">{t("Leerjaar of doelgroep (optioneel)", "Sınıf düzeyi veya hedef grup (isteğe bağlı)")}</label>
            <input id="ai-course-audience" value={audience} maxLength={AI_COURSE_AUDIENCE_MAX_CHARACTERS}
              placeholder={t("Bijvoorbeeld: leerjaar 2, 13–14 jaar", "Örneğin: 2. sınıf, 13–14 yaş")}
              onChange={(event) => setAudience(event.currentTarget.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="ai-course-goals">{t("Leerdoelen (optioneel)", "Öğrenme hedefleri (isteğe bağlı)")}</label>
            <textarea id="ai-course-goals" rows={3} value={goals} maxLength={AI_COURSE_GOALS_MAX_CHARACTERS}
              onChange={(event) => setGoals(event.currentTarget.value)} />
          </div>
          <div className="ai-quiz-options">
            <div className="form-field">
              <label htmlFor="ai-course-modules">{t("Aantal modules", "Modül sayısı")}</label>
              <input id="ai-course-modules" type="number" min={1} max={AI_COURSE_MAX_MODULES} step={1} value={moduleCount}
                onChange={(event) => setModuleCount(event.currentTarget.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="ai-course-lessons">{t("Lessen per module", "Modül başına ders")}</label>
              <input id="ai-course-lessons" type="number" min={1} max={AI_COURSE_MAX_LESSONS_PER_MODULE} step={1} value={lessonsPerModule}
                onChange={(event) => setLessonsPerModule(event.currentTarget.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="ai-course-language">{t("Taal van de cursus", "Kursun dili")}</label>
              <CourseBuilderSelect id="ai-course-language" value={language} onValueChange={setLanguage}
                options={[{ value: "nl", label: "Nederlands" }, { value: "tr", label: "Türkçe" }]} />
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="ai-course-document">{t("Document als bron (optioneel, pdf tot 7 MB)", "Kaynak belge (isteğe bağlı, 7 MB'a kadar PDF)")}</label>
            <FilePicker id="ai-course-document" accept=".pdf,application/pdf"
              onChange={(event) => { setError(""); setFile(event.currentTarget.files?.[0] ?? null); }} />
          </div>
        </fieldset>
        <p className="ai-quiz-help">
          {t(
            "Alleen het onderwerp, je keuzes en het gekozen document gaan naar de AI, nooit gegevens van leerlingen. Het document wordt niet bewaard. Je ziet eerst een voorbeeld; pas als jij op Deze cursus aanmaken klikt, komt er een conceptcursus die je daarna nog helemaal kunt aanpassen.",
            "Yapay zekâya yalnızca konu, seçimleriniz ve seçilen belge gönderilir, öğrenci bilgileri asla gönderilmez. Belge saklanmaz. Önce bir önizleme görürsünüz; Bu kursu oluştur'a tıkladığınızda, daha sonra tamamen düzenleyebileceğiniz bir taslak kurs oluşturulur.",
          )}
        </p>
        {error ? <p className="error-message" role="alert">{error}</p> : null}
        <p className="ai-quiz-status" role="status">
          {pending === "generate" ? t("De AI schrijft de cursus… Dit kan enkele minuten duren.", "Yapay zekâ kursu yazıyor… Bu birkaç dakika sürebilir.") : ""}
        </p>
        <div>
          <button type="submit" className={draft ? "secondary-action" : "primary-action"} disabled={pending !== null}>
            {pending === "generate" ? t("Bezig…", "Hazırlanıyor…") : draft ? t("Nieuw concept maken", "Yeni taslak oluştur") : t("Concept maken", "Taslak oluştur")}
          </button>
        </div>
      </form>
      {draft ? (
        <section className="ai-course-preview" aria-labelledby="ai-course-preview-title">
          <p className="ai-quiz-draft-notice" role="note">
            {t("Dit is een AI-concept. Lees het na; na het aanmaken kun je alles aanpassen in de cursusbouwer.", "Bu bir yapay zekâ taslağıdır. Gözden geçirin; oluşturduktan sonra kurs oluşturucuda her şeyi düzenleyebilirsiniz.")}
          </p>
          <h2 id="ai-course-preview-title">{draft.course.title}</h2>
          {draft.course.description ? <p className="preview-text">{draft.course.description}</p> : null}
          <ol className="ai-course-modules">
            {draft.course.modules.map((courseModule, moduleIndex) => (
              <li key={moduleIndex}>
                <h3>{courseModule.title}</h3>
                {courseModule.description ? <p>{courseModule.description}</p> : null}
                <ol>
                  {courseModule.lessons.map((lesson, lessonIndex) => (
                    <li key={lessonIndex}>
                      <details>
                        <summary>{lesson.title}</summary>
                        <p className="preview-text">{lesson.text}</p>
                      </details>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
          <div>
            <button type="button" className="primary-action" disabled={pending !== null} onClick={create}>
              {pending === "create" ? t("Bezig…", "Oluşturuluyor…") : t("Deze cursus aanmaken", "Bu kursu oluştur")}
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
  if (variant === "plain") return <div className="k-card ai-course-plain">{content}</div>;
  return (
    <details className="ai-quiz-panel" open>
      <summary>{t("Cursus maken met AI", "Yapay zekâ ile kurs oluştur")}</summary>
      {content}
    </details>
  );
}
