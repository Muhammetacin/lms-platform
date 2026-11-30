import { createElement as h } from "react";

export type CourseDeleteControlViewProps = {
  allowDelete?: boolean;
  confirming?: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  onRequestDelete?(): void;
  onCancel?(): void;
  onConfirm?(): void;
};

export function CourseDeleteControlView({
  allowDelete = true,
  confirming = false,
  pending = false,
  errorMessage = null,
  onRequestDelete,
  onCancel,
  onConfirm,
}: CourseDeleteControlViewProps) {
  if (!allowDelete && !errorMessage) return null;
  return h("div", { className: "course-delete-control" },
    errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
    !allowDelete
      ? null
      : confirming
      ? h("section", { className: "confirmation-panel", "aria-labelledby": "delete-course-title" },
          h("h3", { id: "delete-course-title" }, "Cursus verwijderen?"),
          h("p", null, "Dit verwijdert de cursus met alle modules en lessen definitief. Ook toewijzingen, voortgang en cursusbewijzen worden verwijderd."),
          h("div", { className: "form-actions" },
            h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: onCancel }, "Annuleren"),
            h("button", { className: "destructive-action", type: "button", disabled: pending, onClick: onConfirm },
              pending ? "Verwijderen…" : "Definitief verwijderen",
            ),
          ),
        )
      : h("div", { className: "danger-zone-actions" },
          h("button", {
            className: "destructive-action",
            type: "button",
            onClick: onRequestDelete,
          }, "Cursus verwijderen"),
        ),
  );
}
