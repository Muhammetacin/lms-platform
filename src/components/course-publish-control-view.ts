import { createElement as h } from "react";

export function CoursePublishControlView({
  published,
  confirming = false,
  pending = false,
  errorMessage = null,
  issues = [],
  truncated = false,
  onRequestChange,
  onCancel,
  onConfirm,
}: {
  published: boolean;
  confirming?: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  issues?: string[];
  truncated?: boolean;
  onRequestChange?(): void;
  onCancel?(): void;
  onConfirm?(): void;
}) {
  const actionLabel = published ? "Cursus offline zetten" : "Cursus publiceren";
  const pendingLabel = published ? "Offline zetten…" : "Publiceren…";
  const actionClass = published ? "secondary-action" : "primary-action";
  const confirmation = published
    ? "De cursus verdwijnt uit de catalogus en Mijn cursussen. Voortgang en cursusbewijzen blijven bewaard."
    : "Na publicatie staan de modules en lessen vast.";
  return h("section", { className: "course-publish-panel", "aria-labelledby": "course-publishing-heading" },
    h("h3", { id: "course-publishing-heading", tabIndex: -1 }, published ? "Beschikbaarheid" : "Publiceren"),
    published ? null : h("p", null, "Publiceren vergrendelt de cursusinhoud. Werk eerst alle modules en lessen af."),
    errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
    issues.length ? h("ul", { className: "publish-issues", "aria-label": "Publicatievereisten" }, issues.map((issue, index) => h("li", { key: `${index}-${issue}` }, issue))) : null,
    truncated ? h("p", { className: "form-hint" }, "Los de getoonde punten op en controleer daarna opnieuw.") : null,
    confirming
      ? h("section", { className: "confirmation-panel publish-confirmation", "aria-labelledby": "publish-course-confirmation" },
          h("h4", { id: "publish-course-confirmation" }, `${actionLabel}?`),
          h("p", null, confirmation),
          h("div", { className: "form-actions" },
            h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: onCancel }, "Annuleren"),
            h("button", { className: actionClass, type: "button", disabled: pending, onClick: onConfirm }, pending ? pendingLabel : actionLabel),
          ),
        )
      : h("button", { className: actionClass, type: "button", disabled: pending, onClick: onRequestChange }, actionLabel),
  );
}
