import type { UiIconName } from "./ui-icon.ts";

/** Een eigen icoon per trofee, zodat de kast niet uit achttien gelijke bekers bestaat. */
export const trophyIcons: Record<string, UiIconName> = {
  "eerste-stap": "flag", quizstarter: "quiz", "aan-de-slag": "pencil", "eerste-badge": "badge", "dat-ben-ik": "person",
  "op-dreef": "flame", leesrat: "book", foutloos: "target", herkansing: "refresh", gediplomeerd: "certificate",
  doorzetter: "trend", verzamelaar: "layers", boekenwurm: "book", perfectionist: "star", onstuitbaar: "flame",
  "gouden-standaard": "medal", "halverwege-de-top": "signal", present: "calendar", "trouwe-leerling": "hands",
  "altijd-paraat": "clock", "een-jaar-lang-present": "calendar", "meester-van-het-platform": "trophy",
};
