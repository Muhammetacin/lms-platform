import { UiIcon } from "./ui-icon.ts";
import { interfaceText } from "../lib/interface-language.ts";
import { useInterfaceLanguage } from "./interface-language-context.ts";
import { LearnerHistoryWarningView } from "./learner-history-warning-view.ts";
import type { LearnerHistoryBlock } from "../lib/learner-history-core.ts";
import { createElement as h, type FormEvent, type ReactNode } from "react";
import type { CoursePreviewModule } from "../lib/course-preview-core.ts";
import { CourseBuilderActionsMenu } from "./course-builder-actions-menu.ts";
import { CourseBuilderDialog } from "./course-builder-dialog.ts";

export type CourseModuleViewProps = {
  module: CoursePreviewModule;
  index: number;
  moduleCount: number;
  editable: boolean;
  editing?: boolean;
  confirmingDelete?: boolean;
  learnerHistory?: LearnerHistoryBlock | null;
  expanded?: boolean;
  pending?: boolean;
  title?: string;
  description?: string;
  errorMessage?: string | null;
  fieldError?: string | null;
  children?: ReactNode;
  lessonActions?: ReactNode;
  onEdit?(): void;
  onDelete?(): void;
  onMoveUp?(): void;
  onMoveDown?(): void;
  onToggleExpanded?(): void;
  onCancelEdit?(): void;
  onCancelDelete?(): void;
  onConfirmDelete?(): void;
  onSubmit?(event: FormEvent<HTMLFormElement>): void;
  onTitleChange?(value: string): void;
  onDescriptionChange?(value: string): void;
};

export function CourseModuleView({
  module,
  index,
  moduleCount,
  editable,
  editing = false,
  confirmingDelete = false,
  learnerHistory = null,
  expanded = true,
  pending = false,
  title = module.title,
  description = module.description ?? "",
  errorMessage = null,
  fieldError = null,
  children,
  lessonActions,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  onToggleExpanded,
  onCancelEdit,
  onCancelDelete,
  onConfirmDelete,
  onSubmit,
  onTitleChange,
  onDescriptionChange,
}: CourseModuleViewProps) {
  const language = useInterfaceLanguage();
  const t = interfaceText(language);
  const titleErrorId = `module-${module.id}-title-error`;
  const lessonsId = `module-${module.id}-lessons`;
  const dirty = title !== module.title || description !== (module.description ?? "");

  return h("article", { className: "course-module-card", "aria-labelledby": `module-${module.id}-heading` },
    h("header", { className: "course-module-header" },
      h("div", { className: "course-module-title" },
        h("p", { className: "admin-eyebrow" }, `${t("Module", "Modül")} ${index + 1}`),
        h("h3", { id: `module-${module.id}-heading` }, module.title),
        h("p", { className: "course-module-count" }, t(`${module.lessons.length} ${module.lessons.length === 1 ? "les" : "lessen"}`, `${module.lessons.length} ders`)),
      ),
      h("div", { className: "course-module-header-actions" },
        editable ? lessonActions : null,
        h("button", {
          className: "secondary-action course-module-toggle",
          type: "button",
          "aria-expanded": expanded,
          "aria-controls": lessonsId,
          onClick: onToggleExpanded,
        }, expanded ? t("Inklappen", "Daralt") : t("Uitklappen", "Genişlet")),
        editable ? h(CourseBuilderActionsMenu, { label: module.title },
          h("button", { type: "button", disabled: pending || index === 0, onClick: onMoveUp, "aria-label": t(`Verplaats ${module.title} omhoog`, `${module.title} yukarı taşı`) }, t("Omhoog verplaatsen", "Yukarı taşı")),
          h("button", { type: "button", disabled: pending || index === moduleCount - 1, onClick: onMoveDown, "aria-label": t(`Verplaats ${module.title} omlaag`, `${module.title} aşağı taşı`) }, t("Omlaag verplaatsen", "Aşağı taşı")),
          h("button", { className: "ui-action-with-icon", type: "button", disabled: pending, onClick: onEdit }, h(UiIcon, { name: "pencil" }), t("Module bewerken", "Modülü düzenle")),
          h("button", { type: "button", className: "is-destructive", disabled: pending, onClick: onDelete }, t("Module verwijderen", "Modülü sil")),
        ) : h("button", { className: "secondary-action ui-action-with-icon", type: "button", disabled: pending, onClick: onEdit }, h(UiIcon, { name: "pencil" }), t("Module bewerken", "Modülü düzenle")),
      ),
    ),
    h("div", { id: lessonsId, className: "course-module-lessons", hidden: !expanded },
      module.description
        ? h("p", { className: "course-module-description" }, module.description)
        : h("p", { className: "course-module-description is-empty" }, t("Geen beschrijving.", "Açıklama yok.")),
      module.lessons.length === 0
        ? h("p", { className: "builder-empty-lessons" }, editable ? t("Voeg de eerste les toe aan deze module.", "Bu modüle ilk dersi ekleyin.") : t("Er zijn nog geen lessen.", "Henüz ders yok."))
        : null,
      children,
    ),
    h(CourseBuilderDialog, {
      open: editing,
      size: "drawer",
      title: t("Module bewerken", "Modülü düzenle"),
      dirty,
      pending,
      onClose: onCancelEdit ?? (() => {}),
      children: (requestClose) => h("form", { className: "builder-edit-form", onSubmit, noValidate: true },
        errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
        h("div", { className: "form-field" },
          h("label", { htmlFor: `module-${module.id}-title` }, t("Moduletitel", "Modül başlığı")),
          h("input", {
            id: `module-${module.id}-title`,
            name: "title",
            value: title,
            onChange: (event: { currentTarget: { value: string } }) => onTitleChange?.(event.currentTarget.value),
            "aria-invalid": fieldError ? "true" : undefined,
            "aria-describedby": fieldError ? titleErrorId : undefined,
          }),
          fieldError ? h("p", { className: "field-error", id: titleErrorId, role: "alert" }, fieldError) : null,
        ),
        h("div", { className: "form-field" },
          h("label", { htmlFor: `module-${module.id}-description` }, t("Beschrijving (optioneel)", "Açıklama (isteğe bağlı)")),
          h("textarea", {
            id: `module-${module.id}-description`,
            name: "description",
            rows: 3,
            value: description,
            onChange: (event: { currentTarget: { value: string } }) => onDescriptionChange?.(event.currentTarget.value),
          }),
        ),
        h("div", { className: "form-actions" },
          h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: requestClose }, t("Annuleren", "İptal")),
          h("button", { className: "primary-action", type: "submit", disabled: pending }, pending ? t("Opslaan…", "Kaydediliyor…") : t("Module opslaan", "Modülü kaydet")),
        ),
      ),
    }),
    h(CourseBuilderDialog, {
      open: confirmingDelete && editable,
      title: t("Module verwijderen?", "Modül silinsin mi?"),
      description: t("Dit verwijdert de module en alle lessen definitief.", "Modül ve tüm dersleri kalıcı olarak silinir."),
      size: "confirmation",
      pending,
      onClose: onCancelDelete ?? (() => {}),
      children: h("div", { className: "builder-confirmation" },
        errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
        learnerHistory ? h(LearnerHistoryWarningView, { block: learnerHistory, language, subject: "module" }) : null,
        h("div", { className: "form-actions" },
          h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: onCancelDelete }, t("Annuleren", "İptal")),
          learnerHistory?.code === "learner_history_delete_forbidden"
            ? null
            : h("button", { className: "destructive-action", type: "button", disabled: pending, onClick: onConfirmDelete },
                pending
                  ? t("Verwijderen…", "Siliniyor…")
                  : learnerHistory ? t("Toch definitief verwijderen", "Yine de kalıcı olarak sil") : t("Module verwijderen", "Modülü sil")),
        ),
      ),
    }),
  );
}

export function AddModuleFormView({
  open,
  pending = false,
  title = "",
  description = "",
  errorMessage = null,
  onOpen,
  onCancel,
  onSubmit,
  onTitleChange,
  onDescriptionChange,
}: {
  open: boolean;
  pending?: boolean;
  title?: string;
  description?: string;
  errorMessage?: string | null;
  onOpen?(): void;
  onCancel?(): void;
  onSubmit?(event: FormEvent<HTMLFormElement>): void;
  onTitleChange?(value: string): void;
  onDescriptionChange?(value: string): void;
}) {
  const t = interfaceText(useInterfaceLanguage());
  return h("div", { className: "course-builder-add-module" },
    h("button", { className: "primary-action ui-action-with-icon", type: "button", disabled: pending, onClick: onOpen }, h(UiIcon, { name: "plus" }), t("Module toevoegen", "Modül ekle")),
    h(CourseBuilderDialog, {
      open,
      size: "drawer",
      title: t("Module toevoegen", "Modül ekle"),
      dirty: Boolean(title || description),
      pending,
      onClose: onCancel ?? (() => {}),
      children: (requestClose) => h("form", { className: "builder-add-form", onSubmit, noValidate: true },
        errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
        h("div", { className: "form-field" },
          h("label", { htmlFor: "new-module-title" }, t("Moduletitel", "Modül başlığı")),
          h("input", { id: "new-module-title", name: "title", value: title, onChange: (event: { currentTarget: { value: string } }) => onTitleChange?.(event.currentTarget.value) }),
        ),
        h("div", { className: "form-field" },
          h("label", { htmlFor: "new-module-description" }, t("Beschrijving (optioneel)", "Açıklama (isteğe bağlı)")),
          h("textarea", { id: "new-module-description", name: "description", rows: 3, value: description, onChange: (event: { currentTarget: { value: string } }) => onDescriptionChange?.(event.currentTarget.value) }),
        ),
        h("div", { className: "form-actions" },
          h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: requestClose }, t("Annuleren", "İptal")),
          h("button", { className: "primary-action ui-action-with-icon", type: "submit", disabled: pending }, h(UiIcon, { name: "plus" }), pending ? t("Toevoegen…", "Ekleniyor…") : t("Module toevoegen", "Modül ekle")),
        ),
      ),
    }),
  );
}
