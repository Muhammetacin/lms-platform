"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FilePicker } from "@/components/file-picker";
import { useInterfaceLanguage } from "@/components/interface-language";
import { COURSE_IMPORT_MAX_BYTES, courseFileCounts, parseCourseFile, type ImportedCourse } from "@/lib/course-import-core";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";

/** v2.0.13: choose a course file, check what is in it and create it as a draft course. */
export function CourseImport() {
  const t = interfaceText(useInterfaceLanguage());
  const router = useRouter();
  const [course, setCourse] = useState<ImportedCourse | null>(null);
  const [source, setSource] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const invalidFile = (path: string) => path
    ? t(`Dit cursusbestand klopt niet. Controleer dit onderdeel: ${path}`, `Bu kurs dosyası geçerli değil. Şu bölümü kontrol edin: ${path}`)
    : t("Dit is geen geldig cursusbestand.", "Bu geçerli bir kurs dosyası değil.");

  async function choose(file: File | null) {
    setCourse(null);
    setSource(null);
    setError("");
    if (!file) return;
    if (file.size > COURSE_IMPORT_MAX_BYTES) {
      setError(t("Kies een cursusbestand van hoogstens 2 MB.", "En fazla 2 MB boyutunda bir kurs dosyası seçin."));
      return;
    }
    let content: unknown;
    try {
      content = JSON.parse(await file.text());
    } catch {
      setError(invalidFile(""));
      return;
    }
    const parsed = parseCourseFile(content);
    if (!parsed.ok) {
      setError(invalidFile(parsed.path));
      return;
    }
    setCourse(parsed.course);
    setSource(content);
  }

  async function create() {
    if (!course || pending) return;
    setError("");
    setPending(true);
    try {
      const response = await tenantFetch("/api/organizations/course-imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(source),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const body = await response.json().catch(() => ({})) as { courseId?: unknown };
      if (response.ok && typeof body.courseId === "string") {
        router.push(`/admin/courses/${body.courseId}`);
        return;
      }
    } catch {
      // Same message as a refused request.
    }
    setError(t("De cursus kon niet worden aangemaakt. Probeer het opnieuw.", "Kurs oluşturulamadı. Tekrar deneyin."));
    setPending(false);
  }

  const counts = course ? courseFileCounts(course) : null;
  return (
    <details className="ai-quiz-panel">
      <summary>{t("Cursus uit een bestand laden", "Dosyadan kurs yükle")}</summary>
      <div className="ai-quiz-form">
        <div className="form-field">
          <label htmlFor="course-import-file">{t("Cursusbestand (.json, tot 2 MB)", "Kurs dosyası (.json, 2 MB'a kadar)")}</label>
          <FilePicker id="course-import-file" accept=".json,application/json" disabled={pending}
            onChange={(event) => { void choose(event.currentTarget.files?.[0] ?? null); }} />
        </div>
        <p className="ai-quiz-help">
          {t(
            "Alle modules, lessen, quizzen en opdrachten uit het bestand komen in een nieuwe conceptcursus. Leerlingen zien die pas als je hem publiceert.",
            "Dosyadaki tüm modüller, dersler, testler ve görevler yeni bir taslak kursa eklenir. Öğrenciler kursu ancak siz yayınladığınızda görür.",
          )}
        </p>
        {error ? <p className="error-message" role="alert">{error}</p> : null}
      </div>
      {course && counts ? (
        <section className="ai-course-preview" aria-labelledby="course-import-title">
          <h2 id="course-import-title">{course.title}</h2>
          {course.description ? <p className="preview-text">{course.description}</p> : null}
          <p>{t(
            `Modules: ${counts.modules} · Lessen: ${counts.lessons} · Quizzen: ${counts.quizzes} (vragen: ${counts.questions}) · Opdrachten: ${counts.tasks}`,
            `Modül: ${counts.modules} · Ders: ${counts.lessons} · Test: ${counts.quizzes} (soru: ${counts.questions}) · Görev: ${counts.tasks}`,
          )}</p>
          {course.aiContent ? (
            <p className="ai-quiz-draft-notice" role="note">
              {t(
                "Dit bestand bevat inhoud die met AI is gemaakt. Een schoolbeheerder of de directeur keurt de cursus goed voordat hij gepubliceerd kan worden.",
                "Bu dosyada yapay zekâ ile hazırlanmış içerik var. Kurs yayınlanmadan önce okul yöneticisinin veya müdürün onayı gerekir.",
              )}
            </p>
          ) : null}
          <ol className="ai-course-modules">
            {course.modules.map((courseModule, moduleIndex) => (
              <li key={moduleIndex}>
                <h3>{courseModule.title}</h3>
                <ol>{courseModule.lessons.map((lesson, lessonIndex) => <li key={lessonIndex}>{lesson.title}</li>)}</ol>
              </li>
            ))}
          </ol>
          <div>
            <button type="button" className="primary-action" disabled={pending} onClick={create}>
              {pending ? t("Bezig…", "Oluşturuluyor…") : t("Deze cursus aanmaken", "Bu kursu oluştur")}
            </button>
          </div>
        </section>
      ) : null}
    </details>
  );
}
