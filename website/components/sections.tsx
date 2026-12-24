"use client";

import type { ReactNode } from "react";
import { KIconTile } from "@/components/kademe-ui";
import type { UiIconName } from "@/components/ui-icon";
import { interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import type { Translate } from "../language";
import { Brand } from "./site-header";
import { ReportStats, WeekChart } from "./phone/report";

export function Section({ id, tone, children }: { id: string; tone?: "white" | "green"; children: ReactNode }) {
  return <section id={id} className={tone ? `l-${tone}` : undefined}><div className="l-w l-sec">{children}</div></section>;
}

export function SectionHeading({ title, lead }: { title: string; lead: string }) {
  return <div className="l-two l-kop"><h2 className="l-h2">{title}</h2><p className="l-lead">{lead}</p></div>;
}

function Card({ icon, title, text }: { icon: UiIconName; title: string; text: string }) {
  return <div className="k-card l-card"><KIconTile icon={icon} size={40} /><h3 className="l-h3">{title}</h3><p>{text}</p></div>;
}

function RoleCard({ icon, name, items }: { icon: UiIconName; name: string; items: Array<[title: string, text: string]> }) {
  return (
    <div className="k-card l-card">
      <div className="l-cardkop"><KIconTile icon={icon} size={40} /><h3 className="l-h3">{name}</h3></div>
      <ul className="l-list">{items.map(([title, text]) => <li key={title}><b>{title}</b><span>{text}</span></li>)}</ul>
    </div>
  );
}

export function Director({ language }: { language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const facts = [
    [t("Rapport", "Rapor"), t("Actieve leerlingen, afgeronde lessen en quizscores, per maand of schooljaar. Per cursus te openen in Excel.", "Aktif öğrenciler, tamamlanan dersler ve test puanları, aya veya öğretim yılına göre. Her kurs Excel'de açılabilir.")],
    [t("Scorebord", "Liderlik tablosu"), t("Aan of uit, per klas of voor de hele school. U beslist.", "Sınıf başına veya bütün okul için açık ya da kapalı. Karar sizin.")],
    [t("Uw gegevens", "Verileriniz"), t("U downloadt alles van de school in één zipbestand.", "Okulun bütün verilerini tek bir zip dosyasında indirirsiniz.")],
  ];
  return (
    <Section id="directeur" tone="green">
      <div className="l-two l-mid">
        <div>
          <h2 className="l-h2">{t("De hele school in één blik.", "Bütün okul tek bakışta.")}</h2>
          <p className="l-lead l-mt">{t("U ziet hoe elke cursus loopt en volgt de voortgang van elke leerling.", "Her kursun nasıl gittiğini görür, her öğrencinin ilerlemesini takip edersiniz.")}</p>
          <dl className="l-dl">{facts.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
        </div>
        <div className="l-panel"><div className="l-stats"><ReportStats period="month" language={language} /></div><WeekChart language={language} /></div>
      </div>
    </Section>
  );
}

export function Start({ t }: { t: Translate }) {
  return (
    <Section id="start">
      <SectionHeading title={t("Zo begint uw school.", "Okulunuz böyle başlar.")} lead={t("U hoeft niets te installeren. Beginnen met alleen het klasboek mag ook.", "Hiçbir şey kurmanız gerekmez. Yalnızca sınıf defteriyle de başlayabilirsiniz.")} />
      <div className="l-c3">
        <Card icon="settings" title={t("Wij zetten alles klaar", "Her şeyi biz hazırlarız")} text={t("We maken uw school en klassen aan.", "Okulunuzu ve sınıflarınızı oluştururuz.")} />
        <Card icon="upload" title={t("U levert de leerlingenlijst", "Öğrenci listesini siz verirsiniz")} text={t("Een lijst uit Excel (CSV) is genoeg. Wij importeren die.", "Excel'den bir liste (CSV) yeterli. Aktarımı biz yaparız.")} />
        <Card icon="video" title={t("Leraren krijgen een training", "Öğretmenler eğitim alır")} text={t("Online, met de schermen die ze elke week gebruiken.", "Çevrim içi, her hafta kullanacakları ekranlarla.")} />
      </div>
    </Section>
  );
}

export function Audience({ t }: { t: Translate }) {
  return (
    <Section id="overzicht" tone="white">
      <h2 className="l-h2 l-kop">{t("Alles op één plek.", "Her şey tek yerde.")}</h2>
      <div className="l-c4">
        <RoleCard icon="pencil" name={t("Leraar", "Öğretmen")} items={[
          [t("Klasboek", "Sınıf defteri"), t("Aanwezigheid, lesnotitie en huiswerk", "Yoklama, ders notu ve ödev")],
          [t("Cursussen", "Kurslar"), t("Tekst, video via een link, pdf en Word", "Metin, bağlantıyla video, pdf ve Word")],
          [t("Toetsen", "Sınavlar"), t("Quiz, toets, examen en kruiswoord", "Test, yazılı, sınav ve bulmaca")],
          [t("Nakijken", "Değerlendirme"), t("Alles wat wacht in één lijst", "Bekleyen her şey tek listede")],
          [t("AI-hulp naar keuze", "İsteğe bağlı yapay zekâ"), t("De leraar beslist over elk voorstel", "Her öneriye öğretmen karar verir")],
        ]} />
        <RoleCard icon="book" name={t("Leerling", "Öğrenci")} items={[
          [t("Ga verder", "Devam et"), t("De volgende les met één knop", "Sonraki ders tek düğmeyle")],
          [t("Quizzen", "Testler"), t("Eén vraag per scherm", "Her ekranda bir soru")],
          [t("Punten en levels", "Puanlar ve seviyeler"), t("Van level 1 naar level 99", "1. seviyeden 99. seviyeye")],
          [t("Trofeeën", "Kupalar"), t("22 om te verdienen", "Kazanılacak 22 kupa")],
          [t("Klasbadges", "Sınıf rozetleri"), t("Voor een surah of dua uit het hoofd", "Ezberlenen bir sure veya dua için")],
        ]} />
        <RoleCard icon="heart" name={t("Ouder", "Veli")} items={[
          [t("Huiswerk", "Ödev"), t("Elke week bij de les", "Her hafta dersin yanında")],
          [t("Aanwezigheid", "Yoklama"), t("Met de opmerking van de leraar", "Öğretmenin notuyla birlikte")],
          [t("Volgende les", "Sonraki ders"), t("Dag, uur en onderwerp", "Gün, saat ve konu")],
          [t("Eigen taal", "Kendi dili"), t("Schermen in het Nederlands of Turks", "Ekranlar Hollandaca veya Türkçe")],
        ]} />
        <RoleCard icon="reports" name={t("Directeur", "Müdür")} items={[
          [t("Rapport", "Rapor"), t("Per maand of schooljaar", "Aya veya öğretim yılına göre")],
          [t("Klassen en leraren", "Sınıflar ve öğretmenler"), t("Uitnodigen en indelen", "Davet etme ve yerleştirme")],
          [t("Certificaten", "Sertifikalar"), t("Voor wie een cursus afrondt", "Kursu tamamlayanlar için")],
          [t("Export", "Dışa aktarma"), t("Alle gegevens in één zipbestand", "Bütün veriler tek bir zip dosyasında")],
        ]} />
      </div>
    </Section>
  );
}

export function Privacy({ t }: { t: Translate }) {
  return (
    <Section id="privacy">
      <h2 className="l-h2 l-kop">{t("Zorgvuldig met gegevens van kinderen.", "Çocukların verilerine özen.")}</h2>
      <div className="l-c3">
        <Card icon="download" title={t("Alles mee te nemen", "Verileriniz elinizin altında")} text={t("De directeur downloadt de gegevens van de school wanneer dat nodig is.", "Müdür, okulun verilerini gerektiğinde indirir.")} />
        <Card icon="lock" title={t("Klasgenoten zien weinig", "Sınıf arkadaşları az şey görür")} text={t("Naam, level en XP op het scorebord. Badges en trofeeën alleen als de leerling dat aanzet.", "Liderlik tablosunda ad, seviye ve XP. Rozetler ve kupalar yalnızca öğrenci açarsa görünür.")} />
        <Card icon="sparkle" title={t("AI kent geen leerlingen", "Yapay zekâ öğrencileri tanımaz")} text={t("De AI krijgt alleen de gekozen lesinhoud, geen leerlingdossiers, antwoorden of resultaten.", "Yapay zekâya yalnızca seçilen ders içeriği gider; öğrenci dosyaları, cevaplar veya sonuçlar gitmez.")} />
      </div>
    </Section>
  );
}

export function Questions({ t }: { t: Translate }) {
  const questions = [
    [t("Onze leraren zijn niet zo digitaal. Lukt dat?", "Öğretmenlerimiz dijitale pek alışık değil. Olur mu?"), t("Begin met alleen het klasboek: aanwezigheid, een lesnotitie en huiswerk. Een paar tikken per les.", "Yalnızca sınıf defteriyle başlayın: yoklama, ders notu ve ödev. Ders başına birkaç dokunuş.")],
    [t("WhatsApp is toch gratis?", "WhatsApp zaten ücretsiz değil mi?"), t("Ja, maar daar vindt u de aanwezigheid van maart niet terug. In Kademe staat elke les bij de klas.", "Evet, ama mart ayının yoklamasını orada bulamazsınız. Kademe'de her ders kendi sınıfında durur.")],
    [t("Wij hebben geen digitale lessen. En nu?", "Dijital derslerimiz yok. Ne yapacağız?"), t("Uw leraren maken ze in Kademe. Of wij zetten uw digitale materiaal om in een cursus.", "Öğretmenleriniz dersleri Kademe'de hazırlar. İsterseniz dijital malzemenizi biz kursa dönüştürürüz.")],
    [t("Moeten we met AI werken?", "Yapay zekâ kullanmak zorunda mıyız?"), t("Nee. AI is een aanvulling naar keuze, en alles kan ook met de hand.", "Hayır. Yapay zekâ isteğe bağlıdır, her şey elle de yapılabilir.")],
    [t("Moeten we iets installeren?", "Bir şey kurmamız gerekiyor mu?"), t("Nee. Kademe werkt in de browser op computer, tablet en telefoon.", "Hayır. Kademe bilgisayarda, tablette ve telefonda tarayıcıda çalışır.")],
    [t("Wat kost Kademe?", "Kademe'nin ücreti ne kadar?"), t("De prijs hangt af van het aantal leerlingen. Na de demo krijgt u een voorstel voor uw school.", "Fiyat öğrenci sayısına bağlıdır. Demodan sonra okulunuz için bir teklif alırsınız.")],
    [t("Wat als we stoppen?", "Bırakmak istersek ne olur?"), t("Opzeggen kan tot 1 juni, voor het volgende schooljaar. De directeur downloadt eerst alle gegevens van de school in één zipbestand.", "Bir sonraki öğretim yılı için 1 Haziran'a kadar iptal edebilirsiniz. Müdür önce okulun bütün verilerini tek bir zip dosyasında indirir.")],
  ];
  return (
    <Section id="vragen" tone="white">
      <div className="l-two l-tour">
        <h2 className="l-h2">{t("Goed om te weten.", "Bilmeniz iyi olur.")}</h2>
        <div className="l-faqs">
          {questions.map(([question, answer], index) => (
            <details className="l-faq" key={index} open={index === 0 || undefined}>
              <summary>{question}<span className="picker-chevron" aria-hidden="true" /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}

export function Footer({ t }: { t: Translate }) {
  return (
    <footer className="l-w">
      <div className="l-foot">
        <a className="admin-brand" href="#top" aria-label="Kademe"><Brand /></a>
        <a className="learner-nav-link" href="#privacy">{t("Privacy", "Gizlilik")}</a>
        <a className="learner-nav-link" href="#vragen">{t("Vragen", "Sorular")}</a>
        <a className="learner-nav-link" href="#demo">{t("Contact", "İletişim")}</a>
      </div>
      <p className="l-small">{t("Leerling of ouder? Vraag hulp aan uw school. Alle personen en cijfers in de voorbeelden zijn verzonnen.", "Öğrenci veya veli misiniz? Okulunuzdan yardım isteyin. Örneklerdeki bütün kişiler ve sayılar uydurmadır.")}</p>
    </footer>
  );
}
