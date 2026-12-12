import { createElement as h } from "react";
import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { learnerHistoryLines, type LearnerHistoryBlock } from "../lib/learner-history-core.ts";

/** Issue #66: waarschuwing voordat werk van leerlingen definitief verdwijnt. */
export function LearnerHistoryWarningView({
  block,
  language = "nl",
  subject,
}: {
  block: LearnerHistoryBlock;
  language?: InterfaceLanguage;
  subject: "lesson" | "module" | "course";
}) {
  const t = interfaceText(language);
  const forbidden = block.code === "learner_history_delete_forbidden";
  const what = subject === "lesson"
    ? t("deze les", "bu ders")
    : subject === "module" ? t("deze module", "bu modül") : t("deze cursus", "bu kurs");
  return h("section", { className: "learner-history-warning", role: "alert" },
    h("h4", null, t(`Leerlingen hebben al gewerkt aan ${what}`, `Öğrenciler ${what} üzerinde zaten çalıştı`)),
    h("ul", null, ...learnerHistoryLines(block.impact, t).map((line) => h("li", { key: line }, line))),
    forbidden
      ? h("p", null, t(
          "Alleen de directeur of de schoolbeheerder kan dit definitief verwijderen.",
          "Bunu yalnızca müdür veya okul yöneticisi kalıcı olarak silebilir.",
        ))
      : h("p", null, t(
          "Als je verder gaat, worden dit werk en de XP die ermee verdiend is definitief gewist. Dit kan niet ongedaan worden gemaakt.",
          "Devam edersen bu çalışmalar ve onlarla kazanılan XP kalıcı olarak silinir. Bu işlem geri alınamaz.",
        )),
  );
}
