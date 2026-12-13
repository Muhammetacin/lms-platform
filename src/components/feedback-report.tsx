"use client";

import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent } from "react";
import { CourseBuilderSelect } from "@/components/course-builder-select";
import { UiIcon } from "@/components/ui-icon";
import { useInterfaceLanguage } from "@/components/interface-language-context";
import {
  FEEDBACK_LIMITS,
  feedbackCategories,
  feedbackCategoryLabel,
  feedbackTicketCode,
  type FeedbackLessonOption,
} from "@/lib/feedback-core";
import { checkScreenshot, collectFeedbackContext, pastedScreenshotName } from "@/lib/feedback-client";
import { interfaceText } from "@/lib/interface-language";
import { tenantFetch } from "@/lib/tenant-fetch";
import type { FeedbackCategory } from "@/generated/prisma/enums";
import "./feedback.css";

type Shot = { key: string; file: File; name: string; url: string };
type Sent = { id: string; number: number; failedUploads: number };

const megabytes = FEEDBACK_LIMITS.attachmentMaxBytes / 1024 / 1024;

/** LMS-145: "Melden" button with the report dialog (Regie-style). For teachers and up. */
export function FeedbackReportButton({ variant = "header", canView = false }: {
  variant?: "header" | "sidebar" | "floating";
  /** v1.1.8: only the directeur and the platformbeheerder can open reports afterwards. */
  canView?: boolean;
}) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`feedback-trigger feedback-trigger--${variant}`} onClick={() => setOpen(true)}
        aria-haspopup="dialog" title={t("Bug, idee of vraag melden", "Hata, fikir veya soru bildir")}>
        <UiIcon name="flag" />
        <span>{t("Melden", "Bildir")}</span>
      </button>
      {open ? <FeedbackReportDialog canView={canView} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function FeedbackReportDialog({ onClose, canView = false }: { onClose(): void; canView?: boolean }) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [context] = useState(() => collectFeedbackContext(language));
  const [shareContext, setShareContext] = useState(true);
  const [category, setCategory] = useState<FeedbackCategory>("BUG");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState("");
  const [expected, setExpected] = useState("");
  const [actual, setActual] = useState("");
  const [courses, setCourses] = useState<FeedbackLessonOption[] | null>(null);
  const [courseId, setCourseId] = useState(context.courseId ?? "");
  const [lessonId, setLessonId] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => () => shots.forEach((shot) => URL.revokeObjectURL(shot.url)), [shots]);

  useEffect(() => {
    if (category !== "LESSON_CONTENT" || courses !== null) return;
    let cancelled = false;
    tenantFetch("/api/feedback/lessons").then(async (response) => {
      if (!response.ok) throw new Error();
      const body = await response.json() as { courses: FeedbackLessonOption[] };
      if (!cancelled) setCourses(body.courses);
    }).catch(() => { if (!cancelled) setCourses([]); });
    return () => { cancelled = true; };
  }, [category, courses]);

  function addFiles(files: Iterable<File>, pasted = false) {
    const next = [...shots];
    const refused: string[] = [];
    for (const file of files) {
      const check = checkScreenshot(file, next.length);
      if (!check.ok) {
        refused.push(check.reason === "count"
          ? t(`Maximaal ${FEEDBACK_LIMITS.attachmentsPerTicket} screenshots per melding.`, `Bildirim başına en fazla ${FEEDBACK_LIMITS.attachmentsPerTicket} ekran görüntüsü.`)
          : check.reason === "type"
            ? t(`${file.name || "Bestand"}: alleen PNG, JPEG of WEBP.`, `${file.name || "Dosya"}: yalnızca PNG, JPEG veya WEBP.`)
            : t(`${file.name || "Bestand"}: groter dan ${megabytes} MB.`, `${file.name || "Dosya"}: ${megabytes} MB'tan büyük.`));
        if (check.reason === "count") break;
        continue;
      }
      const name = pasted || !file.name ? pastedScreenshotName(file.type) : file.name;
      next.push({ key: crypto.randomUUID(), file, name, url: URL.createObjectURL(file) });
    }
    setShots(next);
    setNotice(refused.length ? [...new Set(refused)].join(" ") : null);
  }

  function removeShot(key: string) {
    setShots((current) => current.filter((shot) => {
      if (shot.key === key) URL.revokeObjectURL(shot.url);
      return shot.key !== key;
    }));
  }

  function onPaste(event: ClipboardEvent) {
    const images = [...event.clipboardData.files].filter((file) => file.type.startsWith("image/"));
    if (images.length === 0) return;
    event.preventDefault();
    addFiles(images, true);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    if (category === "LESSON_CONTENT" && !lessonId) {
      setError(t("Kies de les met de fout.", "Hatanın olduğu dersi seçin."));
      return;
    }
    setPending(true);
    try {
      const { courseId: contextCourse, ...technical } = context;
      const response = await tenantFetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category, title, description,
          ...(category === "BUG" ? { stepsToReproduce: steps, expected, actual } : {}),
          lessonId: category === "LESSON_CONTENT" ? lessonId : null,
          courseId: category === "LESSON_CONTENT" ? null : shareContext ? contextCourse : null,
          context: shareContext ? technical : { language },
        }),
      });
      if (!response.ok) {
        setError(response.status === 400
          ? t("Vul de verplichte velden in (titel, beschrijving en bij een bug de drie bugvelden).", "Zorunlu alanları doldurun (başlık, açıklama ve hatada üç hata alanı).")
          : response.status === 422
            ? t("Die les of cursus hoort niet bij deze school.", "Bu ders veya kurs bu okula ait değil.")
            : t("Melden lukt nu niet. Probeer het later opnieuw.", "Şu anda bildirilemiyor. Daha sonra tekrar deneyin."));
        return;
      }
      const { ticket } = await response.json() as { ticket: { id: string; number: number } };
      let failedUploads = 0;
      for (const shot of shots) {
        const upload = await tenantFetch(`/api/feedback/${ticket.id}/attachments?name=${encodeURIComponent(shot.name)}`, {
          method: "POST", headers: { "Content-Type": shot.file.type }, body: shot.file,
        }).catch(() => null);
        if (!upload?.ok) failedUploads += 1;
      }
      setSent({ id: ticket.id, number: ticket.number, failedUploads });
    } catch {
      setError(t("Melden lukt nu niet. Probeer het later opnieuw.", "Şu anda bildirilemiyor. Daha sonra tekrar deneyin."));
    } finally {
      setPending(false);
    }
  }

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };
  const lessons = courses?.find((course) => course.courseId === courseId)?.lessons ?? [];

  return (
    <dialog ref={dialogRef} className="fb-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}
      onPaste={sent ? undefined : onPaste}>
      {sent ? (
        <div className="fb-dialog-body">
          <div className="fb-dialoghead">
            <h2 id={titleId}>{t("Bedankt voor je melding", "Bildiriminiz için teşekkürler")}</h2>
            <button type="button" className="fb-close" onClick={close} aria-label={t("Sluiten", "Kapat")}>×</button>
          </div>
          <p className="fb-sent">
            {canView
              ? t(`Je melding staat geregistreerd als ${feedbackTicketCode(sent.number)}. Je volgt de status onder Meldingen.`,
                `Bildiriminiz ${feedbackTicketCode(sent.number)} olarak kaydedildi. Durumunu Bildirimler bölümünden takip edebilirsiniz.`)
              : t(`Je melding staat geregistreerd als ${feedbackTicketCode(sent.number)}. De directeur en het Kademe-team bekijken ze.`,
                `Bildiriminiz ${feedbackTicketCode(sent.number)} olarak kaydedildi. Müdür ve Kademe ekibi inceleyecek.`)}
          </p>
          {sent.failedUploads > 0 ? (
            <p className="fb-notice" role="alert">
              {canView
                ? t(`${sent.failedUploads} screenshot(s) konden niet worden opgeslagen. Je kunt ze op de meldingspagina opnieuw toevoegen.`,
                  `${sent.failedUploads} ekran görüntüsü kaydedilemedi. Bildirim sayfasından tekrar ekleyebilirsiniz.`)
                : t(`${sent.failedUploads} screenshot(s) konden niet worden opgeslagen. De melding zelf is wel verstuurd.`,
                  `${sent.failedUploads} ekran görüntüsü kaydedilemedi. Bildirimin kendisi gönderildi.`)}
            </p>
          ) : null}
          <div className="fb-dialogfoot">
            <button type="button" onClick={close}>{t("Sluiten", "Kapat")}</button>
            {canView ? <a className="fb-primary" href={`/admin/feedback/${sent.id}`}>{t("Melding bekijken", "Bildirimi görüntüle")}</a> : null}
          </div>
        </div>
      ) : (
        <form className="fb-dialog-body" onSubmit={submit} noValidate={false}>
          <div className="fb-dialoghead">
            <div>
              <h2 id={titleId}>{t("Melding doen", "Bildirim yap")}</h2>
              <p>{t("Een bug, idee, wijziging of vraag over Kademe.", "Kademe hakkında bir hata, fikir, değişiklik veya soru.")}</p>
            </div>
            <button type="button" className="fb-close" onClick={close} aria-label={t("Sluiten", "Kapat")} disabled={pending}>×</button>
          </div>

          <div className="fb-fields">
            <div className="fb-field fb-wide">
              <span id={`${titleId}-category`}>{t("Soort melding", "Bildirim türü")}</span>
              <CourseBuilderSelect<FeedbackCategory> id={`${titleId}-category-select`} labelId={`${titleId}-category`} name="category"
                value={category} onValueChange={setCategory}
                options={feedbackCategories.map((value) => ({ value, label: feedbackCategoryLabel(value, language) }))} />
            </div>

            {category === "LESSON_CONTENT" ? (
              <>
                <div className="fb-field">
                  <span id={`${titleId}-course`}>{t("Cursus", "Kurs")}</span>
                  <CourseBuilderSelect id={`${titleId}-course-select`} labelId={`${titleId}-course`} name="course"
                    value={courseId} disabled={courses === null}
                    onValueChange={(value) => { setCourseId(value); setLessonId(""); }}
                    options={[{ value: "", label: courses === null ? t("Laden…", "Yükleniyor…") : t("Kies een cursus", "Bir kurs seçin") },
                      ...(courses ?? []).map((course) => ({ value: course.courseId, label: course.courseTitle }))]} />
                </div>
                <div className="fb-field">
                  <span id={`${titleId}-lesson`}>{t("Les", "Ders")}</span>
                  <CourseBuilderSelect id={`${titleId}-lesson-select`} labelId={`${titleId}-lesson`} name="lesson"
                    value={lessonId} disabled={!courseId} onValueChange={setLessonId}
                    options={[{ value: "", label: t("Kies een les", "Bir ders seçin") },
                      ...lessons.map((lesson) => ({ value: lesson.id, label: lesson.title }))]} />
                </div>
              </>
            ) : null}

            <label className="fb-wide">
              {t("Titel", "Başlık")}
              <input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={FEEDBACK_LIMITS.titleMax}
                placeholder={t("Kort: wat is er aan de hand?", "Kısaca: ne oldu?")} />
            </label>
            <label className="fb-wide">
              {t("Beschrijving", "Açıklama")}
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} required rows={4}
                maxLength={FEEDBACK_LIMITS.descriptionMax} />
            </label>

            {category === "BUG" ? (
              <>
                <label className="fb-wide">
                  {t("Stappen om het na te doen", "Tekrar etmek için adımlar")}
                  <textarea value={steps} onChange={(event) => setSteps(event.target.value)} required rows={3} maxLength={FEEDBACK_LIMITS.bugFieldMax}
                    placeholder={t("1. Ga naar …\n2. Klik op …", "1. … sayfasına gidin\n2. … tıklayın")} />
                </label>
                <label>
                  {t("Wat verwachtte je?", "Ne bekliyordunuz?")}
                  <textarea value={expected} onChange={(event) => setExpected(event.target.value)} required rows={2} maxLength={FEEDBACK_LIMITS.bugFieldMax} />
                </label>
                <label>
                  {t("Wat gebeurde er?", "Ne oldu?")}
                  <textarea value={actual} onChange={(event) => setActual(event.target.value)} required rows={2} maxLength={FEEDBACK_LIMITS.bugFieldMax} />
                </label>
              </>
            ) : null}

            <div className="fb-wide">
              <span className="fb-label">{t("Screenshots", "Ekran görüntüleri")}</span>
              <div className={`fb-drop${dragging ? " fb-drop--active" : ""}`}
                onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)} onDrop={onDrop}>
                <UiIcon name="image" />
                <p>
                  {t("Sleep afbeeldingen hierheen, plak met Ctrl+V of ", "Görselleri buraya sürükleyin, Ctrl+V ile yapıştırın veya ")}
                  <button type="button" className="fb-link" onClick={() => fileRef.current?.click()}>{t("kies een bestand", "dosya seçin")}</button>.
                </p>
                <small>{t(`PNG, JPEG of WEBP · max ${megabytes} MB · max ${FEEDBACK_LIMITS.attachmentsPerTicket} stuks`,
                  `PNG, JPEG veya WEBP · en fazla ${megabytes} MB · en fazla ${FEEDBACK_LIMITS.attachmentsPerTicket} adet`)}</small>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden
                  onChange={(event) => { addFiles(event.target.files ?? []); event.target.value = ""; }} />
              </div>
              {notice ? <p className="fb-notice" role="alert">{notice}</p> : null}
              {shots.length ? (
                <ul className="fb-shots">
                  {shots.map((shot) => (
                    <li key={shot.key}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a file that is not uploaded yet */}
                      <img src={shot.url} alt={shot.name} />
                      <span>{shot.name}</span>
                      <button type="button" onClick={() => removeShot(shot.key)} aria-label={t(`Verwijder ${shot.name}`, `${shot.name} kaldır`)}>×</button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="fb-hint">{t("Zet geen privégegevens van leerlingen in een screenshot als dat niet nodig is.",
                "Gerekli değilse ekran görüntüsünde öğrencilerin kişisel bilgilerini göstermeyin.")}</p>
            </div>

            <details className="fb-wide fb-context">
              <summary>
                <label className="fb-tick" onClick={(event) => event.stopPropagation()}>
                  <input type="checkbox" checked={shareContext} onChange={(event) => setShareContext(event.target.checked)} />
                  {t("Technische gegevens meesturen", "Teknik bilgileri gönder")}
                </label>
              </summary>
              <dl>
                <dt>{t("Pagina", "Sayfa")}</dt><dd>{context.pagePath}</dd>
                <dt>{t("Browser", "Tarayıcı")}</dt><dd>{context.userAgent}</dd>
                <dt>{t("Scherm", "Ekran")}</dt><dd>{context.viewport}</dd>
                <dt>{t("Versie", "Sürüm")}</dt><dd>{context.appVersion}</dd>
                <dt>{t("Taal en thema", "Dil ve tema")}</dt><dd>{[context.language, context.theme].filter(Boolean).join(" · ")}</dd>
              </dl>
              <small>{t("Je rol en school weten we al van je account.", "Rolünüzü ve okulunuzu hesabınızdan biliyoruz.")}</small>
            </details>
          </div>

          {error ? <p className="fb-error" role="alert">{error}</p> : null}
          <div className="fb-dialogfoot">
            <button type="button" onClick={close} disabled={pending}>{t("Annuleren", "İptal")}</button>
            <button type="submit" className="fb-primary" disabled={pending}>{pending ? t("Versturen…", "Gönderiliyor…") : t("Melding versturen", "Bildirimi gönder")}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
