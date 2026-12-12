import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h } from "react";
import type { LearnerHistoryBlock } from "../lib/learner-history-core.ts";
import { LearnerHistoryWarningView } from "./learner-history-warning-view.ts";

export type CourseDeleteControlViewProps = {
  language?: InterfaceLanguage;
  allowDelete?: boolean;
  confirming?: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  /** Issue #66: leerlingen hebben al aan de cursus gewerkt; tweede bevestiging met de cursustitel. */
  learnerHistory?: LearnerHistoryBlock | null;
  courseTitle?: string;
  typedTitle?: string;
  onTypedTitleChange?(value: string): void;
  onRequestDelete?(): void;
  onCancel?(): void;
  onConfirm?(): void;
};

export function CourseDeleteControlView({
  language = "nl",
  allowDelete = true,
  confirming = false,
  pending = false,
  errorMessage = null,
  learnerHistory = null,
  courseTitle = "",
  typedTitle = "",
  onTypedTitleChange,
  onRequestDelete,
  onCancel,
  onConfirm,
}: CourseDeleteControlViewProps) {
  const t = interfaceText(language);
  if (!allowDelete && !errorMessage) return null;
  const forbidden = learnerHistory?.code === "learner_history_delete_forbidden";
  const needsTitle = learnerHistory !== null && !forbidden;
  const titleMatches = typedTitle.trim().length > 0 && typedTitle.trim() === courseTitle.trim();
  return h("div", { className: "course-delete-control" },
    errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
    !allowDelete
      ? null
      : confirming
      ? h("section", { className: "confirmation-panel", "aria-labelledby": "delete-course-title" },
          h("h3", { id: "delete-course-title" }, t("Cursus verwijderen?", "Kurs silinsin mi?")),
          h("p", null, t("Dit verwijdert de cursus met alle modules en lessen definitief. Ook toewijzingen, voortgang en cursusbewijzen worden verwijderd.", "Kurs, tüm modülleri ve dersleriyle birlikte kalıcı olarak silinir. Atamalar, ilerleme ve kurs belgeleri de silinir.")),
          learnerHistory ? h(LearnerHistoryWarningView, { block: learnerHistory, language, subject: "course" }) : null,
          needsTitle
            ? h("div", { className: "form-field" },
                h("label", { htmlFor: "delete-course-confirm-title" }, t(`Typ de naam van de cursus om te bevestigen: ${courseTitle}`, `Onaylamak için kursun adını yazın: ${courseTitle}`)),
                h("input", {
                  id: "delete-course-confirm-title",
                  type: "text",
                  value: typedTitle,
                  autoComplete: "off",
                  disabled: pending,
                  onChange: (event: { currentTarget: { value: string } }) => onTypedTitleChange?.(event.currentTarget.value),
                }),
              )
            : null,
          h("div", { className: "form-actions" },
            h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: onCancel }, t("Annuleren", "İptal")),
            forbidden
              ? null
              : h("button", { className: "destructive-action", type: "button", disabled: pending || (needsTitle && !titleMatches), onClick: onConfirm },
                  pending ? t("Verwijderen…", "Siliniyor…") : t("Definitief verwijderen", "Kalıcı olarak sil"),
                ),
          ),
        )
      : h("div", { className: "danger-zone-actions" },
          h("button", {
            className: "destructive-action",
            type: "button",
            onClick: onRequestDelete,
          }, t("Cursus verwijderen", "Kursu sil")),
        ),
  );
}
