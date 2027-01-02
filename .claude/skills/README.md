# Eigen skills

`pr-klaarmaken` en `schermafbeeldingen` zijn voor Kademe geschreven; pas ze gewoon aan als de werkwijze verandert.

# Skills van derden

Nagekeken kopieën; ze werken zichzelf niet bij. Bijwerken: nieuwe versie nakijken, map vervangen en de commit hieronder aanpassen. Verwijderen: de map weghalen, voor Ponytail ook `.claude/rules/ponytail.md`, voor EGM ook `.claude/egm` en `.claude/agents/egm-*`. Pas daarna `.claude/rules/voorrang.md` aan.

| Skill | Bron | Commit | Licentie |
| --- | --- | --- | --- |
| `ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt` | https://github.com/DietrichGebert/ponytail (v5.4.0) | `c01848810e995f356b91dfcf5d1d24fa8c5dda67` | MIT |
| `unslop` | https://github.com/heydamir/unslop, Damir Sokolovsky | `7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd` | CC BY 4.0 |
| `egm`, `egm-*` | https://github.com/google/elephant-goldfish-model (v0.2.0), Google LLC | `b60338cdfbccfd2783ada25473513f3b2a20ac5f` | Apache 2.0 (`.claude/egm/LICENSE`) |
| `i-have-adhd` | https://github.com/ayghri/i-have-adhd, Ayoub Ghriss | `658a9d0ff51e087300d864d8fa3569426337f997` | MIT |
| superpowers: de 15 skills hieronder | https://github.com/obra/superpowers (v7.1.0), Jesse Vincent | `522986dabe61efd8bee711a6ffe30df679cf6195` | MIT (`.claude/skills/LICENSE-superpowers`) |
| `karpathy-guidelines` | https://github.com/multica-ai/andrej-karpathy-skills, forrestchang | `2c606141936f1eeef17fa3043a72095b4765b9c2` | MIT (volgens de README; de bron heeft geen licentiebestand) |

Niet overgenomen van Ponytail: de hooks, de band boven de prompt, `ponytail-help`, `ponytail-gain` en `ponytail-task-to-pr`. De vaste regels staan in `.claude/rules/ponytail.md`. Van unslop ontbreekt alleen `agents/openai.yaml` (voor Codex).

EGM is een plugin met gedeelde bestanden. Hier staan die in `.claude/egm` (persona's, standaarden, uitleg) en de reviewers in `.claude/agents`. Daarvoor zijn alleen de paden en de namen van de reviewers aangepast (`egm:egm-style` heet hier `egm-style`), en het icoonveld is weg. Tests, iconen en bestanden voor andere programma's zijn niet overgenomen.

Van `i-have-adhd` is alleen de skill zelf overgenomen, ongewijzigd. De hooks die hem altijd aanzetten en de bestanden voor andere programma's niet.

De skills van superpowers zijn `brainstorming`, `diagnosing-superpowers`, `dispatching-parallel-agents`, `executing-plans`, `finishing-a-development-branch`, `receiving-code-review`, `requesting-code-review`, `subagent-driven-development`, `systematic-debugging`, `test-driven-development`, `using-git-worktrees`, `using-superpowers`, `verification-before-completion`, `writing-plans` en `writing-skills`. Aangepast:

- Verwijzingen `superpowers:naam` heten hier `naam`.
- Alleen `systematic-debugging`, `test-driven-development`, `verification-before-completion` en `receiving-code-review` starten vanzelf. De andere hebben `disable-model-invocation: true`.
- `brainstorming/scripts/start-server.sh` zet het logo uit dat anders van primeradiant.com komt (met het versienummer erbij).
- De hook die superpowers in elk gesprek aanzet, is niet overgenomen.

# Agents van derden

Vijf agents in `.claude/agents`, door Muhammet gekozen op 1 januari 2027. Elk bestand begint met een blok "Kademe" dat voorgaat op de Engelse tekst eronder. Verwijderen: het bestand weghalen en de regel in `.claude/rules/voorrang.md` aanpassen.

| Agent | Bron | Commit | Licentie |
| --- | --- | --- | --- |
| `bug-reporter` (korte versie) | https://github.com/Anasss/qa-orchestra, Anass Rach | `5df9ad4012f78b9ff6ba551c36a3a0f583d26bf3` | MIT (`.claude/agents/LICENSE-qa-orchestra`) |
| `content-quality-editor`, `ui-ux-tester`, `technical-writer`, `legal-advisor` | https://github.com/VoltAgent/awesome-claude-code-subagents, VoltAgent | `a6e45c61c2c210d4beed9414711cd7b60903ee42` | MIT (`.claude/agents/LICENSE-voltagent`) |

Uit `content-quality-editor` is het npm-pakket `unslop` gehaald: onder die naam staat een programma dat dubbele code zoekt, geen teksten verbetert.
