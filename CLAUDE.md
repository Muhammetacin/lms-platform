@AGENTS.md

# Regels van het platform

`docs/REGELS.md` beschrijft alle bedrijfsregels (rollen en rechten, scholen, klassen, uitnodigingen, cursussen, XP, trofeeën, badges, certificaten, auditlog, e-mail, AI) in schooltaal. Lees het eerst bij een vraag over hoe het platform werkt. Elke PR die een regel toevoegt, wijzigt of weghaalt, werkt `docs/REGELS.md` in dezelfde PR bij.

# Ideeën voor later

`docs/IDEEEN.md` houdt ideeën bij die nog niet beslist of gebouwd zijn. Zet een nieuw idee van de gebruiker daar met datum; is het gebouwd, verplaats het dan naar `docs/REGELS.md`.

# Versienummers

Versie = `MAJOR.MINOR.PATCH` (besluit 12 december 2026). Elke epic verhoogt MINOR met 1 en zet PATCH op 0; de eerste PR van een epic krijgt dat nummer. Elk volgend ticket binnen de epic verhoogt PATCH. Een losse PR buiten een epic verhoogt PATCH. Na 15 epics: MAJOR +1, MINOR en PATCH op 0. Eenmalige uitzondering: v2.0.0 (23-12-2026) is de pilotversie; daarna volgende epic = 2.1.0. Werk in elke PR `package.json`, `src/lib/release-version.ts` en `CHANGELOG.md` bij, en haal main op vlak voor de merge (parallelle PR's botsen op het nummer).
