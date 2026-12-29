# Productie op kademe.online

Kademe draait op Railway in twee omgevingen van hetzelfde project: **staging** (volgt `main`) en **production** (branch `production`). Een nieuwe versie gaat eerst naar staging. Ze komt pas in productie als Muhammet akkoord geeft en `main` naar `production` wordt gemerged.

## Instellingen van de LMS-dienst in productie

| Variabele | Waarde |
| --- | --- |
| `DATABASE_URL` | De eigen database van productie, nooit die van staging |
| `NEXT_PUBLIC_APP_URL` | `https://app.kademe.online`. Klopt dit adres niet, dan weigert de app elke aanmelding (403) en wijzen links in mails naar de verkeerde plek. De waarde wordt tijdens de build vastgelegd: na een wijziging is een nieuwe build nodig |
| `LOGIN_RATE_LIMIT_SECRET` | Een eigen willekeurig geheim van minstens 32 tekens, anders dan op staging. Niet meer wijzigen nadat de tweestapslogin aanstaat |
| `LOGIN_TRUSTED_CLIENT_IP_HEADER` | `x-real-ip` als het domein rechtstreeks op de LMS-dienst staat, zie hieronder |
| `BREVO_API_KEY` | Een eigen sleutel voor productie |
| `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` | `noreply@kademe.online`, `Kademe` |
| `SUPPORT_EMAIL` | `support@kademe.online` |

Zet geheimen alleen in Railway, nooit in de repo, een issue of een bericht.

## Toegang

De gateway met een browserwachtwoord is er om staging (https://staging.kademe.online) af te schermen. Dat adres staat bij de dienst Staging Gateway, en `NEXT_PUBLIC_APP_URL` van de staging-app is hetzelfde adres: inloggen op staging werkt dus alleen daar, niet op het oude Railway-adres. Productie heeft dat slot niet nodig: Kademe heeft een eigen aanmeldpagina.

De app staat op `app.kademe.online`. `kademe.online` is voor de website; die staat op de webhosting bij Vimexx (map `public_html`, certificaat van Let's Encrypt met automatische vernieuwing) en krijgt alleen DNS-records bij het domein in Railway.

Koppel `app.kademe.online` rechtstreeks aan de LMS-dienst (poort 3000). Railway [overschrijft `X-Real-IP`](https://station.railway.com/questions/official-x-real-ip-trust-guarantees-for-baaf8ac9) aan de rand van zijn netwerk, dus een bezoeker kan die header niet zelf invullen. Dat voldoet aan [ADR-060](decisions/ADR-060-login-rate-limiting.md). Staat er later een proxy zoals Cloudflare voor het domein, bekijk deze keuze dan opnieuw.

## Volgorde bij de eerste ingebruikname

1. Controleer dat productie een eigen, lege database heeft en dat de app en de database in EU West (Amsterdam) staan.
2. Zet de instellingen hierboven en bouw opnieuw. De migraties draaien met `pnpm db:migrate:deploy`.
3. Koppel `app.kademe.online` aan de LMS-dienst en zet de healthcheck op `/api/health`.
4. Stel de e-mail in (hieronder).
5. Maak de platformbeheerder: zet `LMS_PLATFORM_ADMIN_EMAIL` en `LMS_PLATFORM_ADMIN_NAME`, en voer één keer `pnpm db:create-platform-admin` uit in de productieomgeving. Het account krijgt een willekeurig wachtwoord dat nergens getoond wordt. Kent de console in Railway `pnpm` niet, voer dan eerst `export PATH="$(tr '\0' '\n' </proc/1/environ | sed -n 's/^PATH=//p')"` uit.
6. Kies op `https://app.kademe.online/login` via **Wachtwoord vergeten?** een eigen wachtwoord. Dit test meteen of de e-mail werkt.
7. Zet de tweestapslogin aan op `/platform/security` en bewaar de reservecodes, vóór de eerste echte leerling. Voor directeurs en schoolbeheerders is hij op productie vanzelf verplicht; per school uitzetten kan op `/organizations`.
8. Zet dagelijkse back-ups aan (vraagt Railway Pro) en plan de opruimtaken, zie [monitoring](monitoring.md).

Zet nooit de demoschool in productie; `pnpm demo:seed` weigert dat ook.

## E-mail op kademe.online

- **support@ en contact@**: gewone mailboxen bij Vimexx, in hetzelfde hostingpakket als de website. Zet de doorstuurdienst van Railway niet aan: die gaat niet samen met een andere mailprovider.
- **noreply@**: verstuurt alleen, via Brevo. Het is geen mailbox. `kademe.online` is in Brevo geverifieerd met de code en de DKIM- en DMARC-records. Zie [e-mail](email-delivery.md).
- De DNS-records staan bij het domein in Railway, niet bij Vimexx. Wijzigt Vimexx een record (MX of DKIM), neem het dan daar over. De nameservers blijven die van Railway.
- Het domein mag maar één SPF-record hebben. Dat ene record noemt zowel Vimexx als Brevo.
