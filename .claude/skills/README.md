# Eigen skills

`pr-klaarmaken` en `schermafbeeldingen` zijn voor Kademe geschreven; pas ze gewoon aan als de werkwijze verandert.

# Skills van derden

Nagekeken kopieën; ze werken zichzelf niet bij. Bijwerken: nieuwe versie nakijken, map vervangen en de commit hieronder aanpassen. Verwijderen: de map weghalen, voor Ponytail ook `.claude/rules/ponytail.md`, voor EGM ook `.claude/egm` en `.claude/agents/egm-*`. Pas daarna `.claude/rules/voorrang.md` aan.

| Skill | Bron | Commit | Licentie |
| --- | --- | --- | --- |
| `ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt` | https://github.com/DietrichGebert/ponytail (v5.4.0) | `c01848810e995f356b91dfcf5d1d24fa8c5dda67` | MIT |
| `unslop` | https://github.com/heydamir/unslop, Damir Sokolovsky | `7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd` | CC BY 4.0 |
| `egm`, `egm-*` | https://github.com/google/elephant-goldfish-model (v0.2.0), Google LLC | `b60338cdfbccfd2783ada25473513f3b2a20ac5f` | Apache 2.0 (`.claude/egm/LICENSE`) |

Niet overgenomen van Ponytail: de hooks, de band boven de prompt, `ponytail-help`, `ponytail-gain` en `ponytail-task-to-pr`. De vaste regels staan in `.claude/rules/ponytail.md`. Van unslop ontbreekt alleen `agents/openai.yaml` (voor Codex).

EGM is een plugin met gedeelde bestanden. Hier staan die in `.claude/egm` (persona's, standaarden, uitleg) en de reviewers in `.claude/agents`. Daarvoor zijn alleen de paden en de namen van de reviewers aangepast (`egm:egm-style` heet hier `egm-style`), en het icoonveld is weg. Tests, iconen en bestanden voor andere programma's zijn niet overgenomen.
