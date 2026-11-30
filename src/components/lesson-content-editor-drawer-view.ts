import { createElement as h, type FormEvent, type ReactNode } from "react";
import { isTextLesson, type LessonTypeValue } from "../lib/lesson-core.ts";
import { lessonTypeLabels } from "../lib/course-builder-ui-core.ts";
import { CourseBuilderDialog } from "./course-builder-dialog.ts";

export function LessonContentEditorDrawerView({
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
  fileFields,
  filePreview,
  onEdit,
  onClose,
  onSubmit,
  onTextChange,
  onUrlChange,
}: {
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
  fileFields?: ReactNode;
  filePreview?: ReactNode;
  onEdit?(): void;
  onClose?(): void;
  onSubmit?(event: FormEvent<HTMLFormElement>): void;
  onTextChange?(value: string): void;
  onUrlChange?(value: string): void;
}) {
  if (type === "QUIZ") {
    return h("div", { className: "lesson-content-panel" },
      h("p", { className: "content-status" }, configured ? "Quiz ingesteld" : "Quiz ontbreekt"),
      quizHref ? h("a", { className: "secondary-action", href: quizHref }, editable ? "Quiz bewerken" : "Quiz bekijken") : null,
    );
  }

  const readOnlySummary = isTextLesson(type)
    ? h("div", { className: "lesson-content-panel" },
        h("p", { className: "content-status" }, configured ? "Inhoud toegevoegd" : "Inhoud ontbreekt"),
        summary ? h("p", { className: "lesson-content-summary" }, summary) : null,
        taskReviewHref ? h("a", { className: "secondary-action", href: taskReviewHref }, "Inzendingen beoordelen") : null,
      )
    : h("div", { className: "lesson-content-panel" },
        h("p", { className: "content-status" }, configured ? "Inhoud toegevoegd" : "Inhoud ontbreekt"),
        filePreview,
        hostname ? h("p", null, "Host van de bron: ", hostname) : null,
        resourceUnavailable ? h("p", null, "Bron niet beschikbaar") : null,
        savedUrl ? h("a", {
          className: "secondary-action",
          href: savedUrl,
          target: "_blank",
          rel: "noopener noreferrer",
          referrerPolicy: "no-referrer",
        }, "Bron openen") : null,
      );

  if (!editable) return readOnlySummary;

  const fieldId = `lesson-${lessonId}-${isTextLesson(type) ? "text" : "url"}`;
  const errorId = `${fieldId}-error`;
  return h("div", { className: "lesson-content-edit" },
    h("div", { className: "lesson-content-overview" },
      readOnlySummary,
      h("button", { className: "secondary-action", type: "button", onClick: onEdit }, "Inhoud bewerken"),
    ),
    h(CourseBuilderDialog, {
      open: editing,
      title: isTextLesson(type) ? "Lesinhoud bewerken" : `Bron bewerken · ${lessonTypeLabels[type]}`,
      description: sourceChoice ? "Kies een HTTPS-link of upload een bestand voor deze les." : "Bewerk de tekst of de HTTPS-link van deze les.",
      size: "drawer",
      dirty,
      pending,
      onClose: onClose ?? (() => {}),
      children: (requestClose) => h("form", { className: "lesson-content-form", onSubmit, noValidate: true },
        h("div", { className: "lesson-content-heading" },
          h("p", { className: "admin-eyebrow" }, "Lesinhoud"),
          h("p", { className: "content-status" }, configured ? "Inhoud toegevoegd" : "Inhoud ontbreekt"),
        ),
        errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
        sourceChoice,
        fileFields ?? (isTextLesson(type)
          ? h("div", { className: "form-field lesson-content-field" },
              h("label", { htmlFor: fieldId }, type === "TASK" ? "Taakinstructies" : "Lesinhoud"),
              h("textarea", {
                id: fieldId,
                name: "text",
                rows: 12,
                maxLength: 100_000,
                value: text,
                onChange: (event: { currentTarget: { value: string } }) => onTextChange?.(event.currentTarget.value),
                "aria-describedby": errorMessage ? errorId : undefined,
                "aria-invalid": errorMessage ? "true" : undefined,
              }),
              h("p", { className: "form-hint" }, "Platte tekst · maximaal 100.000 tekens"),
              errorMessage ? h("p", { className: "field-error", id: errorId }, errorMessage) : null,
            )
          : h("div", { className: "form-field" },
              h("label", { htmlFor: fieldId }, "URL van de bron"),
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
              h("p", { className: "form-hint" }, `${lessonTypeLabels[type]} resource · HTTPS only · up to 2,048 characters`),
              errorMessage ? h("p", { className: "field-error", id: errorId }, errorMessage) : null,
            )),
        h("div", { className: "form-actions lesson-content-form__actions" },
          h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: requestClose }, "Annuleren"),
          h("button", { className: "primary-action", type: "submit", disabled: pending }, pending ? "Opslaan…" : "Lesinhoud opslaan"),
        ),
      ),
    }),
  );
}
