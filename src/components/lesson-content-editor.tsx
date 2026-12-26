"use client";

import { interfaceText } from "@/lib/interface-language";
import { useInterfaceLanguage } from "@/components/interface-language";
import dynamic from "next/dynamic";
import { useState, type FormEvent } from "react";
import { isTextLesson } from "@/lib/lesson-core";
import type { CoursePreviewLesson } from "@/lib/course-preview-core";
import { lessonHasConfiguredContent, updateLessonContentRequest, validateLessonText, validateLessonUrl } from "@/lib/course-builder-ui-core";
import { LessonContentEditorDrawerView } from "@/components/lesson-content-editor-drawer-view";
import { useCourseBuilderMutation } from "@/components/use-course-builder-mutation";
import { LessonUploadView } from "@/components/lesson-upload-view";
import { acceptsLessonFile, isUploadLesson, lessonFilePath, lessonFileRules } from "@/lib/lesson-upload-core";
import { FilePicker } from "@/components/file-picker";
import { parseLessonRichText, plainToRichText, richTextToPlain } from "@/lib/lesson-rich-text";

// De editor is groot; hij laadt pas als een leraar een tekstles bewerkt.
const LessonRichTextEditor = dynamic(() => import("@/components/lesson-rich-text-editor").then((module) => module.LessonRichTextEditor), {
  ssr: false,
  loading: () => <div className="rich-editor rich-editor--loading" aria-busy="true" />,
});

function lessonText(lesson: CoursePreviewLesson): string {
  return lesson.content && "text" in lesson.content ? lesson.content.text ?? "" : "";
}

function lessonUrl(lesson: CoursePreviewLesson): string {
  return lesson.content && "url" in lesson.content ? lesson.content.url ?? "" : "";
}

function textSummary(text: string): string | null {
  if (!text) return null;
  const characters = [...text];
  return characters.length > 240 ? `${characters.slice(0, 240).join("")}…` : text;
}

type ContentDraft = {
  serverKey: string;
  text: string;
  url: string;
  savedText: string;
  savedUrl: string;
  configured: boolean;
};

export function LessonContentEditor({
  courseId,
  moduleId,
  lesson,
  editable,
}: {
  courseId: string;
  moduleId: string;
  lesson: CoursePreviewLesson;
  editable: boolean;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const mutation = useCourseBuilderMutation("content");
  const initialText = lessonText(lesson);
  const initialUrl = lessonUrl(lesson);
  const initialConfigured = lesson.quizConfigured || lessonHasConfiguredContent(lesson.type, lesson.content);
  const serverKey = JSON.stringify([lesson.id, lesson.type, initialText, initialUrl, initialConfigured]);
  const [draft, setDraft] = useState<ContentDraft>(() => ({
    serverKey,
    text: initialText,
    url: initialUrl,
    savedText: initialText,
    savedUrl: initialUrl,
    configured: initialConfigured,
  }));
  if (draft.serverKey !== serverKey) {
    setDraft({
      serverKey,
      text: initialText,
      url: initialUrl,
      savedText: initialText,
      savedUrl: initialUrl,
      configured: initialConfigured,
    });
  }
  const { text, url, savedText, savedUrl, configured: savedConfigured } = draft;
  const [editing, setEditing] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [source, setSource] = useState<"link" | "file">("link");
  const [fileDirty, setFileDirty] = useState(false);
  /** De gewijzigde opgemaakte tekst; null zolang de leraar niets aanpaste. */
  const [richDraft, setRichDraft] = useState<unknown>(null);
  const rules = isUploadLesson(lesson.type) ? lessonFileRules[lesson.type] : null;
  const canUpload = isUploadLesson(lesson.type) && acceptsLessonFile(lesson.type);
  const filePath = lessonFilePath(courseId, lesson.id);
  const dirty = text !== savedText || url !== savedUrl || fileDirty || richDraft !== null;
  const contentPath = `/api/organizations/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/lessons/${encodeURIComponent(lesson.id)}/content`;

  async function saveFile(file?: File, altText = "") {
    if (!rules) return;
    if (file && file.size > rules.limitMB * 1024 * 1024) {
      setFieldError(t(`Kies een bestand van maximaal ${rules.limitMB} MB.`, `En fazla ${rules.limitMB} MB boyutunda bir dosya seçin.`));
      return;
    }
    const target = file ? `${filePath}?${new URLSearchParams({ name: file.name, alt: altText })}` : filePath;
    const result = await mutation.run(target, {
      method: file ? "PUT" : "DELETE",
      headers: { "Content-Type": file ? "application/octet-stream" : "application/json" },
      body: file,
    });
    if (result?.ok) {
      setEditing(false);
      setFileDirty(false);
      return;
    }
    const code = (result?.body as { error?: string } | null)?.error;
    if (code === "invalid_file_name") setFieldError(t("Kies een bestandsnaam van maximaal 180 tekens, zonder schuine strepen of stuurtekens.", "Eğik çizgi ve denetim karakteri içermeyen, en fazla 180 karakterlik bir dosya adı seçin."));
    if (code === "invalid_alt_text") setFieldError(t("Vul een alternatieve tekst van maximaal 240 tekens in.", "En fazla 240 karakterlik bir alternatif metin girin."));
    if (result?.status === 413) setFieldError(t(`Kies een bestand van maximaal ${rules.limitMB} MB.`, `En fazla ${rules.limitMB} MB boyutunda bir dosya seçin.`));
    if (result?.status === 415) setFieldError(t("Dit bestand komt niet overeen met een toegestaan formaat voor deze les.", "Dosya biçimi bu ders için desteklenmiyor."));
    if (result?.status === 409) setFieldError(t("Zet de cursus offline en open de les opnieuw om het bestand te wijzigen.", "Dosyayı değiştirmek için kursu yayından kaldırıp dersi yeniden açın."));
  }

  function setDownloadable(downloadable: boolean) {
    setFieldError(null);
    void mutation.run(filePath, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ downloadable }) });
  }

  async function saveContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldError(null);
    if (rules && source === "file") {
      const form = new FormData(event.currentTarget);
      const file = form.get("file");
      const altText = String(form.get("alt") ?? "").trim();
      if (!(file instanceof File) || !file.size) {
        setFieldError(t("Kies een bestand om te uploaden.", "Yüklenecek bir dosya seçin."));
        return;
      }
      if (lesson.type === "IMAGE" && !altText) {
        setFieldError(t("Beschrijf de afbeelding in het veld Alternatieve tekst.", "Görseli Alternatif metin alanında açıklayın."));
        return;
      }
      await saveFile(file, altText);
      return;
    }
    if (lesson.type === "TEXT") {
      if (richDraft === null) {
        setEditing(false);
        return;
      }
      const richText = parseLessonRichText(richDraft);
      if (!richText) {
        setFieldError(t("De lesinhoud is te lang (maximaal 100.000 tekens) of bevat iets dat niet kan. Maak de tekst korter of wis de opmaak.", "Ders içeriği çok uzun (en fazla 100.000 karakter) veya desteklenmeyen bir öğe içeriyor. Metni kısaltın veya biçimi temizleyin."));
        return;
      }
      if (!editable && !richTextToPlain(richText).trim()) {
        setFieldError(t("Een gepubliceerde les kan niet leeg zijn.", "Yayımlanmış bir ders boş olamaz."));
        return;
      }
      const result = await mutation.run(contentPath, updateLessonContentRequest({ type: "TEXT", richText }));
      if (result?.ok) {
        const savedValue = richTextToPlain(richText).trim();
        setDraft((current) => ({ ...current, text: savedValue, savedText: savedValue, configured: Boolean(savedValue) }));
        setRichDraft(null);
        setEditing(false);
      }
      return;
    }
    if (isTextLesson(lesson.type)) {
      const validated = validateLessonText(text, language);
      if (!validated.valid) {
        setFieldError(validated.error);
        return;
      }
      const result = await mutation.run(contentPath, updateLessonContentRequest({ type: "TEXT", text: validated.value }));
      if (result?.ok) {
        const savedValue = validated.value ?? "";
        setDraft((current) => ({ ...current, text: savedValue, savedText: savedValue, configured: Boolean(validated.value) }));
        setEditing(false);
      }
      return;
    }
    if (lesson.type === "QUIZ") return;
    const validated = validateLessonUrl(url, language);
    if (!validated.valid) {
      setFieldError(validated.error);
      return;
    }
    if (lesson.upload && !validated.value.value) {
      setFieldError(t("Vul een HTTPS-link in om het huidige bestand te vervangen.", "Mevcut dosyayı değiştirmek için bir HTTPS bağlantısı girin."));
      return;
    }
    const result = await mutation.run(contentPath, updateLessonContentRequest({ type: lesson.type, url: validated.value.value }));
    if (result?.ok) {
      const savedValue = validated.value.value ?? "";
      setDraft((current) => ({ ...current, url: savedValue, savedUrl: savedValue, configured: Boolean(validated.value.value) }));
      setEditing(false);
    }
  }

  const safeUrl = isTextLesson(lesson.type) || lesson.type === "QUIZ" ? null : validateLessonUrl(savedUrl);
  const safeLink = safeUrl?.valid ? safeUrl.value : null;

  function chooseSource(next: "link" | "file") {
    setSource(next);
    setFieldError(null);
    mutation.setErrorMessage(null);
  }

  const removeFileButton = (
    <button type="button" className="secondary-action" disabled={mutation.pending} onClick={() => { setFieldError(null); void saveFile(); }}>
      {t("Bestand verwijderen", "Dosyayı kaldır")}
    </button>
  );

  return (
    <LessonContentEditorDrawerView language={language}
      lessonId={lesson.id}
      type={lesson.type}
      editable={editable}
      editing={editing}
      dirty={dirty}
      configured={savedConfigured || Boolean(lesson.upload)}
      quizHref={lesson.type === "QUIZ" ? `/admin/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(lesson.id)}` : undefined}
      taskReviewHref={lesson.type === "TASK" ? `/admin/courses/${encodeURIComponent(courseId)}/tasks/${encodeURIComponent(lesson.id)}` : undefined}
      text={text}
      url={url}
      savedUrl={safeLink?.href ?? ""}
      summary={isTextLesson(lesson.type) ? textSummary(savedText) : null}
      hostname={safeLink?.hostname ?? null}
      resourceUnavailable={!isTextLesson(lesson.type) && lesson.type !== "QUIZ" && savedConfigured && safeLink === null}
      pending={mutation.pending}
      errorMessage={fieldError ?? mutation.errorMessage}
      sourceChoice={canUpload ? (
        <fieldset className="lesson-source-choice" disabled={mutation.pending}>
          <legend>{t("Bron voor deze les", "Ders kaynağı")}</legend>
          <label><input type="radio" name="lesson-source" checked={source === "link"} onChange={() => chooseSource("link")} /> {t("HTTPS-link", "HTTPS bağlantısı")}</label>
          <label><input type="radio" name="lesson-source" checked={source === "file"} onChange={() => chooseSource("file")} /> {t("Bestand uploaden", "Dosya yükle")}</label>
        </fieldset>
      ) : null}
      sourceNote={rules && !canUpload ? (
        <div className="lesson-file-fields">
          <p className="form-hint">{t(
            "Videobestanden uploaden kan voorlopig niet. Zet de video online, bijvoorbeeld als verborgen video op YouTube, en plak hieronder de link.",
            "Video dosyası yükleme şimdilik kapalı. Videoyu internete yükleyin (örneğin YouTube'da liste dışı olarak) ve bağlantısını aşağıya yapıştırın.",
          )}</p>
          {lesson.upload ? <>
            <p>{t("Huidig bestand:", "Mevcut dosya:")} {lesson.upload.name}</p>
            {removeFileButton}
          </> : null}
        </div>
      ) : null}
      fileFields={rules && source === "file" ? (
        <div className="lesson-file-fields" onChange={() => { setFileDirty(true); setFieldError(null); mutation.setErrorMessage(null); }}>
          {lesson.upload ? <p>{t("Huidig bestand:", "Mevcut dosya:")} {lesson.upload.name}</p> : null}
          <div className="form-field">
            <label htmlFor={`file-${lesson.id}`}>{t("Bestand", "Dosya")}</label>
            <FilePicker id={`file-${lesson.id}`} name="file" accept={rules.extensions} disabled={mutation.pending} />
            <p className="form-hint">{rules.extensions.replaceAll(".", "").replaceAll(",", ", ").toUpperCase()} · {t("maximaal", "en fazla")} {rules.limitMB} MB</p>
          </div>
          {lesson.type === "IMAGE" ? <div className="form-field">
            <label htmlFor={`alt-${lesson.id}`}>{t("Alternatieve tekst", "Alternatif metin")}</label>
            <input id={`alt-${lesson.id}`} name="alt" defaultValue={lesson.upload?.altText ?? ""} maxLength={240} disabled={mutation.pending} />
          </div> : null}
          {lesson.upload ? removeFileButton : null}
        </div>
      ) : null}
      richTextField={lesson.type === "TEXT" ? (labelId, describedBy) => (
        <LessonRichTextEditor courseId={courseId} lessonId={lesson.id} labelId={labelId} describedBy={describedBy} disabled={mutation.pending}
          initial={lesson.content && "rich" in lesson.content && lesson.content.rich ? lesson.content.rich : plainToRichText(savedText)}
          onChange={(doc) => {
            setRichDraft(doc);
            setFieldError(null);
            mutation.setErrorMessage(null);
          }} />
      ) : undefined}
      filePreview={lesson.upload ? <>
        <LessonUploadView language={language} courseId={courseId} lessonId={lesson.id} upload={lesson.upload} />
        {lesson.upload.mediaType === "application/pdf" ? <div className="team-switch-row">
          <button type="button" role="switch" aria-checked={lesson.upload.downloadable} aria-describedby={`download-${lesson.id}`} className="learning-settings-switch team-switch"
            disabled={mutation.pending} onClick={() => setDownloadable(!lesson.upload!.downloadable)}>
            <span aria-hidden="true" className="learning-settings-switch-track"><span /></span>
            <span>{t("Leerlingen mogen downloaden", "Öğrenciler indirebilir")}</span>
          </button>
          <p className="k-muted" id={`download-${lesson.id}`}>{lesson.upload.downloadable
            ? t("Leerlingen kunnen het document lezen en downloaden.", "Öğrenciler belgeyi okuyabilir ve indirebilir.")
            : t("Leerlingen kunnen het document alleen in Kademe lezen.", "Öğrenciler belgeyi yalnızca Kademe'de okuyabilir.")}</p>
          {!editing && mutation.errorMessage ? <p className="error-message" role="alert">{mutation.errorMessage}</p> : null}
        </div> : null}
      </> : null}
      onEdit={() => {
        setDraft((current) => ({ ...current, text: current.savedText, url: current.savedUrl }));
        setFieldError(null);
        mutation.setErrorMessage(null);
        setSource(lesson.upload && canUpload ? "file" : "link");
        setFileDirty(false);
        setRichDraft(null);
        setEditing(true);
      }}
      onClose={() => {
        setEditing(false);
        setDraft((current) => ({ ...current, text: current.savedText, url: current.savedUrl }));
        setFieldError(null);
        mutation.setErrorMessage(null);
        setFileDirty(false);
        setRichDraft(null);
      }}
      onSubmit={saveContent}
      onTextChange={(value) => {
        setDraft((current) => ({ ...current, text: value }));
        setFieldError(null);
        mutation.setErrorMessage(null);
      }}
      onUrlChange={(value) => {
        setDraft((current) => ({ ...current, url: value }));
        setFieldError(null);
        mutation.setErrorMessage(null);
      }}
    />
  );
}
