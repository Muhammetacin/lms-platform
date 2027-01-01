# Voorrang bij Ponytail, unslop, EGM en de agents

De regels van dit project gaan altijd voor op Ponytail (`ponytail.md` hiernaast), de skill unslop en de skills `egm-*` (Elephant-Goldfish Model).

- Antwoord in het Nederlands. Teksten in de app zijn Turks en Nederlands, in schooltaal (leerling, klas, leraar, directeur). De Engelse voorbeelden in de skills gaan over stijl, niet over taal.
- Ponytail maakt de code kleiner, niet het werk: tests, `docs/REGELS.md`, `CHANGELOG.md` en het versienummer horen bij elke PR zoals `CLAUDE.md` voorschrijft.
- Unslop gebruik je alleen als Muhammet erom vraagt of bij het ontwerpen van een scherm. Kademe heeft al een goedgekeurd ontwerp: `docs/designsysteem.md`, de tokens `--k-*`, het lettertype Inter, de thema's en de medaillekleuren blijven. Werk dus in de "polish mode" van unslop, en leg grotere ideeën eerst voor.
- Botsen Ponytail en unslop, dan bepaalt unslop hoe een scherm eruitziet en Ponytail hoe weinig code daarvoor nodig is.
- Zegt Muhammet "stop ponytail", dan geldt `ponytail.md` niet meer in dat gesprek.
- EGM (een ontwerp uitwerken en laten nalezen door verse agents) start alleen als Muhammet erom vraagt, bijvoorbeeld met `/egm`. De Skill-tool weigert deze skills: lees dan `.claude/skills/egm/SKILL.md` en volg het. Alle paden die met `.claude/` beginnen, gelden vanaf de hoofdmap van deze repo. Een goedgekeurd ontwerp komt in `docs/designs/`; tussenrapporten commit je niet.
- EGM beoordeelt een ontwerp voor het bouwen, Ponytail stuurt het bouwen zelf. Voor code nakijken is er `ponytail-review`.
- De agents `bug-reporter`, `content-quality-editor`, `ui-ux-tester`, `technical-writer` en `legal-advisor` volgen eerst de projectregels en het blok "Kademe" bovenaan hun bestand, dan pas hun Engelse tekst. `content-quality-editor` is voor teksten, de skill `unslop` voor schermen.
