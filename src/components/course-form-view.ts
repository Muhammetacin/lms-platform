import { UiIcon } from "./ui-icon.ts";
import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h, type FormEvent } from "react";

export type CourseFormViewProps = {
  language?: InterfaceLanguage;
  mode: "create" | "edit";
  title: string;
  description: string;
  pending?: boolean;
  titleError?: string | null;
  descriptionError?: string | null;
  errorMessage?: string | null;
  successMessage?: string | null;
  onSubmit?(event: FormEvent<HTMLFormElement>): void;
  onTitleChange?(value: string): void;
  onDescriptionChange?(value: string): void;
};

export function CourseFormView({
  language = "nl",
  mode,
  title,
  description,
  pending = false,
  titleError = null,
  descriptionError = null,
  errorMessage = null,
  successMessage = null,
  onSubmit,
  onTitleChange,
  onDescriptionChange,
}: CourseFormViewProps) {
  const t = interfaceText(language);
  const titleDescriptions = ["course-title-hint", titleError ? "course-title-error" : null].filter(Boolean).join(" ");
  const descriptionDescriptions = ["course-description-hint", descriptionError ? "course-description-error" : null].filter(Boolean).join(" ");

  return h("form", { className: "course-form", onSubmit, noValidate: true },
    errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
    successMessage ? h("p", { className: "success-message", role: "status" }, successMessage) : null,
    h("div", { className: "form-field" },
      h("label", { htmlFor: "course-title" }, t("Titel", "Başlık")),
      h("input", {
        id: "course-title",
        name: "title",
        type: "text",
        autoComplete: "off",
        value: title,
        required: true,
        onChange: (event: { currentTarget: { value: string } }) => onTitleChange?.(event.currentTarget.value),
        "aria-invalid": titleError ? "true" : undefined,
        "aria-describedby": titleDescriptions,
      }),
      h("p", { className: "form-hint", id: "course-title-hint" }, t("Verplicht · 2–160 tekens", "Zorunlu · 2–160 karakter")),
      titleError ? h("p", { className: "field-error", id: "course-title-error" }, titleError) : null,
    ),
    h("div", { className: "form-field" },
      h("label", { htmlFor: "course-description" }, t("Beschrijving", "Açıklama")),
      h("textarea", {
        id: "course-description",
        name: "description",
        rows: 5,
        value: description,
        onChange: (event: { currentTarget: { value: string } }) => onDescriptionChange?.(event.currentTarget.value),
        "aria-invalid": descriptionError ? "true" : undefined,
        "aria-describedby": descriptionDescriptions,
      }),
      h("p", { className: "form-hint", id: "course-description-hint" }, t("Optioneel · maximaal 4.000 tekens", "İsteğe bağlı · en fazla 4.000 karakter")),
      descriptionError ? h("p", { className: "field-error", id: "course-description-error" }, descriptionError) : null,
    ),
    mode === "create" ? h("p", { className: "course-form-note" }, h(UiIcon, { name: "info" }),
      t("De cursus start als concept. Leerlingen zien hem pas na \u201cPubliceren\u201d.", "Kurs taslak olarak başlar. Öğrenciler onu ancak \u201cYayımla\u201d dedikten sonra görür.")) : null,
    h("div", { className: "form-actions" },
      h("a", { className: "secondary-action", href: "/admin/courses" }, t("Annuleren", "İptal")),
      h("button", { className: "primary-action ui-action-with-icon", type: "submit", disabled: pending },
        h(UiIcon, { name: mode === "create" ? "arrow" : "check" }),
        pending ? t("Opslaan…", "Kaydediliyor…") : mode === "create" ? t("Cursus aanmaken", "Kurs oluştur") : t("Wijzigingen opslaan", "Değişiklikleri kaydet"),
      ),
    ),
  );
}
