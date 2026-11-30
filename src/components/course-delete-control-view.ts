import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h } from "react";

export type CourseDeleteControlViewProps = {
  language?: InterfaceLanguage;
  allowDelete?: boolean;
  confirming?: boolean;
  pending?: boolean;
  errorMessage?: string | null;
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
  onRequestDelete,
  onCancel,
  onConfirm,
}: CourseDeleteControlViewProps) {
  const t = interfaceText(language);
  if (!allowDelete && !errorMessage) return null;
  return h("div", { className: "course-delete-control" },
    errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
    !allowDelete
      ? null
      : confirming
      ? h("section", { className: "confirmation-panel", "aria-labelledby": "delete-course-title" },
          h("h3", { id: "delete-course-title" }, t("Cursus verwijderen?", "Kurs silinsin mi?")),
          h("p", null, t("Dit verwijdert de cursus met alle modules en lessen definitief. Ook toewijzingen, voortgang en cursusbewijzen worden verwijderd.", "Kurs, tüm modülleri ve dersleriyle birlikte kalıcı olarak silinir. Atamalar, ilerleme ve kurs belgeleri de silinir.")),
          h("div", { className: "form-actions" },
            h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: onCancel }, t("Annuleren", "İptal")),
            h("button", { className: "destructive-action", type: "button", disabled: pending, onClick: onConfirm },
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
