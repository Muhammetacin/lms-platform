import { createElement as h, type ReactNode } from "react";
import { interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { PublicStatePage } from "./auth-layout.ts";
import { UiIcon, type UiIconName } from "./ui-icon.ts";
import { PRIVACY_VERSION } from "../lib/privacy-consent-core.ts";

/** LMS-157 (#167): every cookie Kademe sets. Keep in step with the code; tests/privacy.test.ts checks it. */
export const privacyCookies = [
  { name: "__Host-lms_session", nl: "Houdt je aangemeld: tot 7 dagen na je laatste bezoek, hoogstens 30 dagen. In de ontwikkelomgeving heet hij lms_session.", tr: "Oturumunu açık tutar: son ziyaretinden sonra 7 gün, en fazla 30 gün. Geliştirme ortamında adı lms_session.", lifetime: { nl: "7 tot 30 dagen", tr: "7 ile 30 gün" } },
  { name: "__Host-lms_device", nl: "Alleen als je dit zelf aanvinkt: onthoudt dit toestel, zodat je bij het aanmelden geen code van je telefoon nodig hebt. In de ontwikkelomgeving heet hij lms_device.", tr: "Yalnızca sen işaretlersen: bu cihazı hatırlar, böylece girişte telefonundaki kod gerekmez. Geliştirme ortamında adı lms_device.", lifetime: { nl: "7 dagen", tr: "7 gün" } },
  { name: "lms_organization", nl: "Onthoudt welke school je hebt gekozen.", tr: "Seçtiğin okulu hatırlar.", lifetime: { nl: "Tot je de browser sluit", tr: "Tarayıcı kapanana kadar" } },
  { name: "lms-interface-language", nl: "Onthoudt je taal (Nederlands of Turks).", tr: "Dil tercihini hatırlar (Felemenkçe veya Türkçe).", lifetime: { nl: "1 jaar", tr: "1 yıl" } },
  { name: "lms-interface-theme", nl: "Onthoudt je kleurthema.", tr: "Renk temanı hatırlar.", lifetime: { nl: "1 jaar", tr: "1 yıl" } },
  { name: "lms-interface-mode", nl: "Onthoudt licht of donker.", tr: "Açık veya koyu görünümü hatırlar.", lifetime: { nl: "1 jaar", tr: "1 yıl" } },
] as const;

/** Date of this statement. Change it with every change to the text: everyone is then asked to confirm again. */
export const PRIVACY_VERSION_DATE = PRIVACY_VERSION;

export function PrivacyView({ language = "nl", languageControl, supportEmail, consent }: {
  language?: InterfaceLanguage;
  languageControl?: ReactNode;
  supportEmail?: string | null;
  /** LMS-179: the confirmation form, shown instead of the link back to signing in. */
  consent?: ReactNode;
}) {
  const t = interfaceText(language);
  const toc: Array<{ id: string; title: string }> = [];
  const icons: Record<string, UiIconName> = {
    "privacy-who": "teams", "privacy-what": "file", "privacy-why": "target", "privacy-who-sees": "view",
    "privacy-services": "globe", "privacy-retention": "clock", "privacy-rights": "hands", "privacy-confirm": "checkCircle", "privacy-cookies": "info",
  };
  const section = (id: string, title: string, ...body: ReactNode[]) => {
    toc.push({ id, title });
    return h("section", { className: "privacy-section", "aria-labelledby": id },
      h("h2", { id }, h("span", { className: "privacy-section-icon" }, h(UiIcon, { name: icons[id] ?? "info" })), h("span", null, title)), ...body);
  };
  const list = (...items: string[]) => h("ul", null, ...items.map((item, index) => h("li", { key: index }, item)));
  const contact = supportEmail
    ? h("a", { href: `mailto:${supportEmail}` }, supportEmail)
    : t("de directeur van je school", "okulunun müdürü");

  const sections = [
    section("privacy-who", t("Wie is verantwoordelijk?", "Kim sorumlu?"),
        h("p", null, t(
          "Je school beslist welke gegevens in Kademe komen en waarvoor. De school is daarom verantwoordelijk voor je gegevens (verwerkingsverantwoordelijke). Kademe bouwt en beheert het platform in opdracht van de school (verwerker) en gebruikt je gegevens nooit voor iets anders.",
          "Hangi verilerin Kademe'ye girdiğine ve ne için kullanıldığına okulun karar verir. Bu yüzden verilerinden okul sorumludur (veri sorumlusu). Kademe platformu okul adına geliştirir ve yönetir (veri işleyen) ve verilerini asla başka bir amaçla kullanmaz.",
        )),
      ),

    section("privacy-what", t("Welke gegevens?", "Hangi veriler?"),
        list(
          t("Je naam, e-mailadres, rol en klas.", "Adın, e-posta adresin, rolün ve sınıfın."),
          t("Wat je leert: voltooide lessen, quizantwoorden en scores, opdrachten en de feedback van je leraar.", "Öğrendiklerin: tamamlanan dersler, sınav cevapları ve puanlar, ödevler ve öğretmeninin geri bildirimi."),
          t("Klasboek, als je school dat gebruikt: of je aanwezig, te laat of afwezig was in een les, of dat gewettigd was, en een korte opmerking van je leraar.", "Okulun kullanıyorsa sınıf defteri: bir derste var mıydın, geç mi kaldın, yok muydun, bu izinli miydi ve öğretmeninin kısa notu."),
          t("XP, levels, trofeeën, badges en certificaten, met een notitie van je leraar bij een klasbadge.", "XP, seviyeler, kupalar, rozetler ve sertifikalar; sınıf rozetinde öğretmeninin notu da olabilir."),
          t("Een profielfoto, alleen als je er zelf een kiest.", "Profil fotoğrafı, sadece kendin seçersen."),
          t("Je wachtwoord bewaren we nooit leesbaar, alleen versleuteld.", "Parolan asla okunabilir şekilde saklanmaz, sadece şifrelenmiş olarak."),
          t("Bij personeel: een logboek van wijzigingen in het beheer (auditlog).", "Personel için: yönetimdeki değişikliklerin kaydı (denetim kaydı)."),
        ),
      ),

    section("privacy-why", t("Waarvoor?", "Ne için?"),
        h("p", null, t(
          "Alleen om lessen te geven, je voortgang te volgen, beloningen toe te kennen en het platform veilig te houden. Geen reclame, geen verkoop van gegevens en geen profilering.",
          "Sadece ders vermek, ilerlemeni takip etmek, ödül vermek ve platformu güvende tutmak için. Reklam yok, veri satışı yok, profil oluşturma yok.",
        )),
      ),

    section("privacy-who-sees", t("Wie ziet wat?", "Kim neyi görür?"),
        list(
          t("Je leraren, de schoolbeheerder en de directeur van je eigen school zien je voortgang en je aanwezigheid.", "Kendi okulundaki öğretmenlerin, okul yöneticisi ve müdür ilerlemeni ve devam durumunu görür."),
          t("Leerlingen uit je klas zien je naam en je level, en op het scorebord je XP. Je trofeeën, badges en certificaten zien ze alleen als je dat zelf aanzet op je profiel. Leerlingen uit andere klassen zien niets van je.", "Sınıfındaki öğrenciler adını, seviyeni ve skor tablosunda XP'ni görür. Kupalarını, rozetlerini ve sertifikalarını sadece profilinde kendin açarsan görürler. Diğer sınıflardaki öğrenciler senin hakkında hiçbir şey görmez."),
          t("Je e-mailadres, je profielfoto, je aanwezigheid, je antwoorden en wat je leraar over je schrijft, zien andere leerlingen nooit.", "E-posta adresini, profil fotoğrafını, devam durumunu, cevaplarını ve öğretmeninin senin hakkında yazdıklarını diğer öğrenciler asla görmez."),
          t("Meldt je ouder zich aan met jouw account, dan ziet die alles wat jij ziet.", "Velin senin hesabınla giriş yaparsa senin gördüğün her şeyi görür."),
          t("Andere scholen zien niets van jouw school.", "Diğer okullar senin okulundan hiçbir şey göremez."),
        ),
      ),

    section("privacy-services", t("Welke diensten gebruiken we?", "Hangi hizmetleri kullanıyoruz?"),
        list(
          t("Railway: de server en de database waar Kademe op draait.", "Railway: Kademe'nin çalıştığı sunucu ve veritabanı."),
          t("Een e-maildienst: voor uitnodigingen (met je naam en die van je school) en het herstellen van je wachtwoord.", "Bir e-posta hizmeti: davetler (adın ve okulunun adıyla) ve parola sıfırlama için."),
          t("Anthropic (AI): alleen als je school de AI-assistent gebruikt, en dan alleen met lesinhoud. Gegevens van leerlingen gaan nooit naar de AI.", "Anthropic (yapay zekâ): sadece okulun yapay zekâ asistanını kullanıyorsa ve sadece ders içeriğiyle. Öğrenci verileri asla yapay zekâya gönderilmez."),
        ),
      ),

    section("privacy-retention", t("Hoe lang?", "Ne kadar süre?"),
        list(
          t("Je leergegevens en je aanwezigheid blijven bewaard zolang je bij de school bent ingeschreven, tot de school je account verwijdert.", "Öğrenme verilerin ve devam durumun okula kayıtlı olduğun sürece, okul hesabını silene kadar saklanır."),
          t("Het auditlog: 1 jaar.", "Denetim kaydı: 1 yıl."),
          t("Schermafbeeldingen bij meldingen: 6 maanden na het afsluiten.", "Bildirimlerdeki ekran görüntüleri: kapatıldıktan 6 ay sonra silinir."),
        ),
      ),

    section("privacy-rights", t("Jouw rechten", "Hakların"),
        h("p", null, t(
          "Je mag je gegevens inzien, laten verbeteren of laten verwijderen, en een kopie vragen. Ben je jonger dan 13 jaar, dan doen je ouders dat voor jou. Vraag het aan ",
          "Verilerini görme, düzelttirme, sildirme ve bir kopyasını isteme hakkın var. 13 yaşından küçüksen bunu ailen senin için yapar. Şuraya sor: ",
        ), contact, t(
          ". Ben je het niet eens met hoe je gegevens worden gebruikt, dan kun je klacht indienen bij de Gegevensbeschermingsautoriteit (gegevensbeschermingsautoriteit.be).",
          ". Verilerinin kullanılma şeklini kabul etmiyorsan Belçika Veri Koruma Otoritesi'ne (gegevensbeschermingsautoriteit.be) şikâyette bulunabilirsin.",
        )),
      ),

    section("privacy-confirm", t("Bevestigen dat je dit gelezen hebt", "Okuduğunu onaylamak"),
        h("p", null, t(
          "Bij je eerste aanmelding bevestig je dat je deze verklaring gelezen hebt. Zonder die bevestiging kun je Kademe niet gebruiken. We bewaren welke versie je bevestigde en wanneer. Passen we deze verklaring aan, dan vragen we het opnieuw.",
          "İlk kez giriş yapan herkes önce bu açıklamayı okuduğunu onaylar. Bu onay olmadan Kademe'yi kullanamazsın. Hangi sürümü ne zaman onayladığını saklarız. Bu açıklamayı değiştirirsek tekrar sorarız.",
        )),
        h("p", null, t(
          "Je school gebruikt je gegevens om les te geven; dat is de grond waarop ze dat mag, niet je bevestiging. Met de bevestiging laat je weten dat je weet wat er met je gegevens gebeurt. Voor iets extra's, zoals een profielfoto, beslis je altijd zelf (onder 13 jaar: je ouders via de school).",
          "Okulun verilerini ders vermek için kullanır; buna izin veren temel budur, senin onayın değil. Onayınla verilerine ne olduğunu bildiğini göstermiş olursun. Profil fotoğrafı gibi ekstra bir şeye her zaman kendin karar verirsin (13 yaşından küçüksen ailen okul aracılığıyla).",
        )),
      ),

    section("privacy-cookies", t("Cookies", "Çerezler"),
        h("p", null, t(
          "Kademe gebruikt alleen cookies die nodig zijn om het platform te laten werken. Er zijn geen cookies voor statistieken, reclame of sociale media. Daarom vragen we geen toestemming.",
          "Kademe sadece platformun çalışması için gerekli çerezleri kullanır. İstatistik, reklam veya sosyal medya çerezi yoktur. Bu yüzden izin istemiyoruz.",
        )),
        h("div", { className: "privacy-table-wrap" },
          h("table", { className: "privacy-table" },
            h("thead", null, h("tr", null,
              h("th", { scope: "col" }, t("Naam", "Ad")),
              h("th", { scope: "col" }, t("Waarvoor", "Ne için")),
              h("th", { scope: "col" }, t("Hoe lang", "Ne kadar")),
            )),
            h("tbody", null, ...privacyCookies.map((cookie) => h("tr", { key: cookie.name },
              h("th", { scope: "row" }, h("code", null, cookie.name)),
              h("td", { "data-label": t("Waarvoor", "Ne için") }, language === "tr" ? cookie.tr : cookie.nl),
              h("td", { "data-label": t("Hoe lang", "Ne kadar") }, cookie.lifetime[language]),
            ))),
          ),
        ),
        h("p", null, t(
          "Maak je een quiz, dan bewaart je browser je antwoorden tot je indient of het tabblad sluit. Zo ben je ze niet kwijt als het internet wegvalt.",
          "Test çözerken tarayıcın cevaplarını gönderene veya sekmeyi kapatana kadar saklar. Böylece internet kesilirse kaybolmazlar.",
        )),
      ),

  ];

  return h(PublicStatePage, { language, languageControl, showLogin: !consent },
    h("article", { className: "privacy-page", "aria-labelledby": "privacy-title" },
      h("header", { className: "privacy-head" },
        h("p", { className: "admin-eyebrow" }, t("Privacy en cookies", "Gizlilik ve çerezler")),
        h("h1", { id: "privacy-title" }, t("Hoe Kademe met je gegevens omgaat", "Kademe verilerini nasıl kullanır")),
        h("p", { className: "privacy-updated" }, h(UiIcon, { name: "calendar" }), t("Laatst bijgewerkt op 29 december 2026.", "Son güncelleme: 29 Aralık 2026.")),
        consent ? h("p", { className: "privacy-consent-intro" }, t(
          "Lees eerst hoe Kademe met je gegevens omgaat. Onderaan bevestig je dat je dit gelezen hebt; daarna kun je verder.",
          "Önce Kademe'nin verilerini nasıl kullandığını oku. En altta bunu okuduğunu onaylarsın; sonra devam edebilirsin.",
        )) : null,
      ),
      h("div", { className: "privacy-layout" },
        h("nav", { className: "privacy-toc", "aria-label": t("Inhoud", "İçindekiler") },
          h("p", { className: "privacy-toc-title" }, t("Inhoud", "İçindekiler")),
          h("ol", null, ...toc.map((item) => h("li", { key: item.id }, h("a", { href: `#${item.id}` }, item.title)))),
        ),
        h("div", { className: "privacy-body" },
          ...sections,
          consent ?? h("a", { className: "k-auth-secondary privacy-back", href: "/login" }, h(UiIcon, { name: "previous" }), h("span", null, t("Terug naar aanmelden", "Oturum açmaya dön"))),
        ),
      ),
    ),
  );
}
