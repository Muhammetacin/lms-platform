# Demoscholen (LMS-139)

`pnpm demo:seed` bouwt een fictieve school om het platform te tonen. Er zijn drie scholen, los van elkaar; `DEMO_SEED_CONFIRM` kiest welke gebouwd wordt.

| School | Taal van de inhoud | `DEMO_SEED_CONFIRM` | Adressen op |
| --- | --- | --- | --- |
| Weekendschool Yıldız (demo) | Nederlands en Turks naast elkaar | `demo-weekendschool-yildiz` | `yildiz.example.com` |
| Çınar Okulu (demo), sinds v2.0.11 | Turks | `demo-cinar-okulu` | `cinar.example.com` |
| School De Zonnewijzer (demo), sinds v2.0.11 | Nederlands | `demo-school-de-zonnewijzer` | `zonnewijzer.example.com` |

Çınar Okulu en School De Zonnewijzer hebben dezelfde opbouw als Yıldız (5 collega's, 24 leerlingen, 4 klassen, 5 cursussen, voortgang, klasbadges, klasboek, auditlog en een melding), met eigen mensen en eigen lessen. De taal van de knoppen en menu's kiest de gebruiker zelf, los van de school. De inhoud staat in `src/lib/demo-seed-content-tr.ts` en `src/lib/demo-seed-content-nl.ts`.

## Wat er in Weekendschool Yıldız zit
- **Mensen** (allemaal verzonnen, adressen op `@yildiz.example.com`, een gereserveerd domein): directeur, schoolbeheerder, 3 leraren en 24 leerlingen.
- **Klassen**: Groep 3-4, Groep 5-6, Brugklas en Tieners, met lestijden op zaterdag en zondag. Leraren zitten in hun klassen.
- **Cursussen** (NL + TR): Turkse taal (quiz met alle vraagtypen, opdracht, kruiswoordraadsel, badge), Rekenen (quizzen + toets met 3 pogingen, badge), Nederlands (quizzen, opdracht, certificaat), Geschiedenis en cultuur (quiz, opdracht, examen met 2 pogingen, certificaat, ook in de catalogus) en een conceptcursus.
- **Voortgang** over de laatste tien weken, vooral op weekenddagen: lessen, quizpogingen (met herkansingen), open antwoorden en opdrachten die door een leraar zijn nagekeken, een paar die nog wachten op nakijken, een opdracht die werd teruggestuurd, en badges/certificaten volgens dezelfde regels als in de app. XP, levels en trofeeën volgen daar vanzelf uit.
- **Klasbadges** (LMS-140): o.a. Surah Al-Fatiha (altijd geldig), Ayat al-Kursi en de dua voor het eten (jaarlijks), Gebedsdua's (elke drie maanden, staat binnenkort bij Te controleren) en Surah Al-Ikhlas en Al-Falaq (elke twee maanden, deels verlopen en deels al opnieuw goedgekeurd), plus Behulpzaam in de klas met een notitie. Ze worden uitgereikt door een leraar van de klas.
- **Auditlog** (v1.4.27): de klassen die de directeur aanmaakte, welke cursus aan welke klas is toegewezen en de eerste acht uitgereikte klasbadges, elk met een eigen tijdstip.
- **Melding** (v1.4.29): Elif Kaya meldt dat een quiz een goed antwoord fout rekent (bug, In beoordeling), met een statuswijziging en een reactie in de tijdlijn.

## Uitvoeren
```bash
DEMO_SEED_CONFIRM=demo-weekendschool-yildiz DEMO_SEED_PASSWORD='<minstens 12 tekens>' pnpm demo:seed
```
- Het script gebruikt `DATABASE_URL` en print de accounts, nooit het wachtwoord. Alle demo-accounts krijgen `DEMO_SEED_PASSWORD`.
- **Herhaalbaar**: bij een nieuwe run wordt de gekozen demoschool (en alleen die) gewist en opnieuw opgebouwd; datums schuiven mee met vandaag. Bestaande sessies van demo-accounts worden afgemeld. De cursussen houden bij elke run dezelfde id (sinds v1.4.7), zodat hun cursusbeeld en links gelijk blijven.
- **Veiligheid**: zonder `DEMO_SEED_CONFIRM` gebeurt niets; een omgeving met `APP_ENV`, `DEPLOYMENT_ENV`, `ENVIRONMENT`, `VERCEL_ENV` of `RAILWAY_ENVIRONMENT_NAME` = `production` wordt altijd geweigerd (`NODE_ENV` niet, want staging draait ook met `NODE_ENV=production`). Een demo-adres dat ook lid is van een andere school wordt niet aangeraakt. Er worden geen e-mails verstuurd.
