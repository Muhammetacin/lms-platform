import { createElement as h } from "react";

export function CoursePublishControlView({
  published,
  confirming = false,
  pending = false,
  errorMessage = null,
  issues = [],
  truncated = false,
  onRequestPublish,
  onCancel,
  onConfirm,
}: {
  published: boolean;
  confirming?: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  issues?: string[];
  truncated?: boolean;
  onRequestPublish?(): void;
  onCancel?(): void;
  onConfirm?(): void;
}) {
  if (published) return null;
  return h("section", { className: "course-publish-panel", "aria-labelledby": "course-publishing-heading" },
    h("h3", { id: "course-publishing-heading", tabIndex: -1 }, "Publiceren"),
    h("p", null, "Publiceren vergrendelt de cursusinhoud. Werk eerst alle modules en lessen af."),
    errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
    issues.length ? h("ul", { className: "publish-issues", "aria-label": "Publicatievereisten" }, issues.map((issue, index) => h("li", { key: `${index}-${issue}` }, issue))) : null,
    truncated ? h("p", { className: "form-hint" }, "Los de getoonde punten op en controleer daarna opnieuw.") : null,
    confirming
      ? h("section", { className: "confirmation-panel publish-confirmation", "aria-labelledby": "publish-course-confirmation" },
          h("h4", { id: "publish-course-confirmation" }, "Cursus publiceren?"),
          h("p", null, "Na publicatie staan de modules en lessen vast."),
          h("div", { className: "form-actions" },
            h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: onCancel }, "Annuleren"),
            h("button", { className: "primary-action", type: "button", disabled: pending, onClick: onConfirm }, pending ? "Publiceren…" : "Cursus publiceren"),
          ),
        )
      : h("button", { className: "primary-action", type: "button", disabled: pending, onClick: onRequestPublish }, "Cursus publiceren"),
  );
}
