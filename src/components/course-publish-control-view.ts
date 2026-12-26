import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { createElement as h } from "react";

export function CoursePublishControlView({
  language = "nl",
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
  language?: InterfaceLanguage;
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
  const t = interfaceText(language);
  const actionLabel = published ? t("Cursus offline zetten", "Kursu yayından kaldır") : t("Cursus publiceren", "Kursu yayımla");
  const pendingLabel = published ? t("Offline zetten…", "Yayından kaldırılıyor…") : t("Publiceren…", "Yayımlanıyor…");
  const actionClass = published ? "secondary-action" : "primary-action";
  const confirmation = published
    ? t("De cursus verdwijnt uit de catalogus en Mijn cursussen. Voortgang en cursusbewijzen blijven bewaard.", "Kurs katalogdan ve Kurslarım sayfasından kaldırılır. İlerleme ve kurs belgeleri saklanır.")
    : t("Na publicatie kun je alleen titels en lestekst nog verbeteren.", "Yayımladıktan sonra yalnızca başlıkları ve ders metnini düzeltebilirsiniz.");
  return h("section", { className: "course-publish-panel", "aria-labelledby": "course-publishing-heading" },
    h("h3", { id: "course-publishing-heading", tabIndex: -1 }, published ? t("Beschikbaarheid", "Erişilebilirlik") : t("Publiceren", "Yayımla")),
    published ? null : h("p", null, t("Werk eerst alle modules en lessen af. Na publicatie staat de opbouw vast.", "Önce tüm modülleri ve dersleri tamamlayın. Yayımladıktan sonra kursun yapısı kilitlenir.")),
    errorMessage ? h("p", { className: "error-message", role: "alert" }, errorMessage) : null,
    issues.length ? h("ul", { className: "publish-issues", "aria-label": t("Publicatievereisten", "Yayımlama koşulları") }, issues.map((issue, index) => h("li", { key: `${index}-${issue}` }, issue))) : null,
    truncated ? h("p", { className: "form-hint" }, t("Los de getoonde punten op en controleer daarna opnieuw.", "Gösterilen sorunları giderip tekrar kontrol edin.")) : null,
    confirming
      ? h("section", { className: "confirmation-panel publish-confirmation", "aria-labelledby": "publish-course-confirmation" },
          h("h4", { id: "publish-course-confirmation" }, `${actionLabel}?`),
          h("p", null, confirmation),
          h("div", { className: "form-actions" },
            h("button", { className: "secondary-action", type: "button", disabled: pending, onClick: onCancel }, t("Annuleren", "İptal")),
            h("button", { className: actionClass, type: "button", disabled: pending, onClick: onConfirm }, pending ? pendingLabel : actionLabel),
          ),
        )
      : h("button", { className: actionClass, type: "button", disabled: pending, onClick: onRequestChange }, actionLabel),
  );
}
