import { StatusBadge } from "./status-badge.ts";
import { UiIcon } from "./ui-icon.ts";
import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, type FormEvent, type ReactNode } from "react";
import { isTextLesson, type LessonTypeValue } from "../lib/lesson-core.ts";
import { lessonTypeLabels } from "../lib/course-builder-ui-core.ts";
import { CourseBuilderDialog } from "./course-builder-dialog.ts";

export function LessonContentEditorDrawerView({
  language = "nl",
  lessonId,
  type,
  editable,
  editing = false,
  dirty = false,
  configured,
  quizHref,
  taskReviewHref,
  text = "",
  url = "",
  savedUrl = "",
  summary = null,
  hostname = null,
  resourceUnavailable = false,
  pending = false,
  errorMessage = null,
  sourceChoice,
  sourceNote,
  fileFields,
  richTextField,
  filePreview,
  onEdit,
  onClose,
  onSubmit,
  onTextChange,
  onUrlChange,
}: {
  language?: InterfaceLanguage;
  lessonId: string;
  type: LessonTypeValue;
  editable: boolean;
  editing?: boolean;
  dirty?: boolean;
  configured: boolean;
  quizHref?: string;
  taskReviewHref?: string;
  text?: string;
  url?: string;
  savedUrl?: string;
  summary?: string | null;
  hostname?: string | null;
  resourceUnavailable?: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  sourceChoice?: ReactNode;
  sourceNote?: ReactNode;
  fileFields?: ReactNode;
  /** Editor met opmaak voor een tekstles; zonder deze prop blijft het een gewoon tekstvak (opdracht). */
  richTextField?: (labelId: string, describedBy: string | undefined) => ReactNode;
  filePreview?: ReactNode;
  onEdit?(): void;
  onClose?(): void;
  onSubmit?(event: FormEvent<HTMLFormElement>): void;
  onTextChange?(value: string): void;
  onUrlChange?(value: string): void;
}) {
  const t = interfaceText(language);
  if (type === "QUIZ") {
    return h("div", { className: "lesson-content-panel" },
      h("p", { className: "content-status" }, configured ? t("Quiz ingesteld", "Test yapılandırıldı") : t("Quiz ontbreekt", "Test eksik")),
      quizHref ? h("a", { className: editable ? "secondary-action ui-action-with-icon" : "secondary-action", href: quizHref }, editable ? h(UiIcon, { name: "pencil" }) : null, editable ? t("Quiz bewerken", "Testi düzenle") : t("Quiz bekijken", "Testi görüntüle")) : null,
    );
  }

  const readOnlySummary = isTextLesson(type)
    ? h("div", { className: "lesson-content-panel" },
        h("p", { className: "content-status" }, h(StatusBadge, { tone: configured ? "positive" : "warning" }, configured ? t("Inhoud toegevoegd", "İçerik eklendi") : t("Inhoud ontbreekt", "İçerik eksik"))),
        summary ? h("p", { className: "lesson-content-summary" }, summary) : null,
        taskReviewHref ? h("a", { className: "secondary-action", href: taskReviewHref }, editable
          ? t("Taak en criteria (met AI)", "Görev ve ölçütler (yapay zekâ ile)")
          : t("Inzendingen beoordelen", "Gönderimleri değerlendir")) : null,
      )
    : h("div", { className: "lesson-content-panel" },
        h("p", { className: "content-status" }, h(StatusBadge, { tone: configured ? "positive" : "warning" }, configured ? t("Inhoud toegevoegd", "İçerik eklendi") : t("Inhoud ontbreekt", "İçerik eksik"))),
        filePreview,
        hostname ? h("p", null, t("Host van de bron: ", "Kaynağın sunucusu: "), hostname) : null,
        resourceUnavailable ? h("p", null, t("Bron niet beschikbaar", "Kaynak kullanılamıyor")) : null,
        savedUrl ? h("a", {
          className: "secondary-action",
          href: savedUrl,
          target: "_blank",
          rel: "noopener noreferrer",
          referrerPolicy: "no-referrer",
        }, t("Bron openen", "Kaynağı aç")) : null,
      );

  // Lestekst mag ook in een gepubliceerde cursus verbeterd worden.
  if (!editable && type !== "TEXT") return readOnlySummary;

  const fieldId = `lesson-${lessonId}-${isTextLesson(type) ? "text" : "url"}`;
  const errorId = `${fieldId}-error`;
  return h("div", { className: "lesson-content-edit" },
    h("div", { className: "lesson-content-overview" },
      readOnlySummary,
      h("button", { className: "secondary-action ui-action-with-icon", type: "button", onClick: onEdit }, h(UiIcon, { name: "pencil" }), t("Inhoud bewerken", "İçeriği düzenle")),
    ),
    h(CourseBuilderDialog, {
      open: editing,
      title: isTextLesson(type) ? t("Lesinhoud bewerken", "Ders içeriğini düzenle") : t(`Bron bewerken · ${lessonTypeLabels[type]}`, "Kaynağı düzenle"),
      description: sourceChoice ? t("Kies een HTTPS-link of upload een bestand voor deze les.", "Bu ders için bir HTTPS bağlantısı seçin veya dosya yükleyin.") : type === "TEXT"
        ? t("Leerlingen zien de les zoals je ze hier opmaakt.", "Öğrenciler dersi burada biçimlendirdiğiniz gibi görür.")
        : t("Bewerk de tekst of de HTTPS-link van deze les.", "Dersin metnini veya HTTPS bağlantısını düzenleyin."),
      size: "drawer",
      dirty,
      pending,
      onClose: onClose ?? (() => {}),
      children: (requestClose) => h("form", { className: "lesson-content-form", onSubmit, noValidate: true },
        h("div", { className: "lesson-content-heading" },
          h("p", { className: "admin-eyebrow" }, t("Lesinhoud", "Ders içeriği")),
          h("p", { className: "content-status" }, h(StatusBadge, { tone: configured ? "positive" : "warning" }, configured ? t("Inhoud toegevoegd", "İçerik eklendi") : t("Inhoud ontbreekt", "İçerik eksik"))),
        ),
        errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
        sourceChoice,
        sourceNote,
        fileFields ?? (isTextLesson(type)
          ? h("div", { className: "form-field lesson-content-field" },
              h("label", richTextField ? { id: `${fieldId}-label` } : { htmlFor: fieldId }, type === "TASK" ? t("Taakinstructies", "Görev talimatları") : t("Lesinhoud", "Ders içeriği")),
              richTextField ? richTextField(`${fieldId}-label`, errorMessage ? errorId : undefined) : h("textarea", {
                id: fieldId,
                name: "text",
                rows: 12,
                maxLength: 100_000,
                value: text,
                onChange: (event: { currentTarget: { value: string } }) => onTextChange?.(event.currentTarget.value),
                "aria-describedby": errorMessage ? errorId : undefined,
                "aria-invalid": errorMessage ? "true" : undefined,
              }),
              h("p", { className: "form-hint" }, richTextField
                ? t("Maximaal 100.000 tekens. Van de tekst naar de werkbalk: Alt+F10.", "En fazla 100.000 karakter. Metinden araç çubuğuna: Alt+F10.")
                : t("Platte tekst · maximaal 100.000 tekens", "Düz metin · en fazla 100.000 karakter")),
              errorMessage ? h("p", { className: "field-error", id: errorId }, errorMessage) : null,
            )
          : h("div", { className: "form-field" },
              h("label", { htmlFor: fieldId }, t("URL van de bron", "Kaynak URL’si")),
              h("input", {
                id: fieldId,
                name: "url",
                type: "url",
                inputMode: "url",
                autoComplete: "url",
                maxLength: 2048,
                placeholder: "https://…",
                value: url,
                onChange: (event: { currentTarget: { value: string } }) => onUrlChange?.(event.currentTarget.value),
                "aria-describedby": errorMessage ? errorId : undefined,
                "aria-invalid": errorMessage ? "true" : undefined,
              }),
              h("p", { className: "form-hint" }, t(`${lessonTypeLabels[type]} · alleen HTTPS · maximaal 2.048 tekens`, "Yalnızca HTTPS · en fazla 2.048 karakter")),
              errorMessage ? h("p", { className: "field-error", id: errorId }, errorMessage) : null,
            )),
        h("div", { className: "form-actions lesson-content-form__actions" },
          h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: requestClose }, t("Annuleren", "İptal")),
          h("button", { className: "primary-action", type: "submit", disabled: pending }, pending ? t("Opslaan…", "Kaydediliyor…") : t("Lesinhoud opslaan", "Ders içeriğini kaydet")),
        ),
      ),
    }),
  );
}
