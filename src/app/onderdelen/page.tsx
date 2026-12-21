import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseCover } from "@/components/course-cover";
import { KMoreMenu } from "@/components/kademe-more-menu";
import {
  KActionBar, KChip, KCourseCard, KDataList, KIconTile, KLessonRow, KLevelRing, KMedal, KMedalItem, KPageHeader,
  KProgressBar, KResultCard, KStatTile, KStateCard, KStatusText, KWeekTile,
} from "@/components/kademe-ui";
import { UiIcon } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import "./onderdelen.css";

/**
 * Kademe 2.0 (v1.4.9): staalkaart van de gedeelde onderdelen. Alleen zichtbaar met KADEME_SHOWCASE=1
 * (de schermafbeeldingstests zetten die aan); in elke andere omgeving geeft dit adres 404.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Onderdelen | Kademe", robots: { index: false, follow: false } };

export default async function ShowcasePage() {
  if (process.env.KADEME_SHOWCASE !== "1") notFound();
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const courseA = "7b0c3f0e-5a52-4e0b-9a51-0f3e1c2b7d11";
  const courseB = "1d6a2c44-8a3e-4f51-b0c2-62e8d1f4a903";
  const courseC = "c2f9e8b1-3d47-4a6c-8e15-9b0a7d6c5e24";

  return (
    <main className="showcase">
      <KPageHeader
        eyebrow={t("Kademe 2.0", "Kademe 2.0")}
        title={t("Gedeelde onderdelen", "Ortak bileşenler")}
        description={t("Elk onderdeel dat de paginagroepen gebruiken, in het huidige thema.", "Sayfa gruplarının kullandığı her bileşen, geçerli temada.")}
        actions={<>
          <a className="secondary-action ui-action-with-icon" href="#lijst"><UiIcon name="download" />{t("Importeren", "İçe aktar")}</a>
          <a className="primary-action ui-action-with-icon" href="#lijst"><UiIcon name="userPlus" />{t("Leerling toevoegen", "Öğrenci ekle")}</a>
        </>}
      />

      <section className="showcase-section" aria-labelledby="sc-states">
        <h2 id="sc-states">{t("Toestandkaart", "Durum kartı")}</h2>
        <div className="showcase-grid showcase-grid--2">
          <KStateCard illustration="empty" titleId="sc-empty" title={t("Nog geen cursussen", "Henüz kurs yok")}
            text={t("Je leraar zet een cursus voor je klaar. Daarna zie je hem hier.", "Öğretmenin senin için bir kurs hazırlayacak. Sonra burada görürsün.")}
            action={<a className="primary-action ui-action-with-icon" href="#"><UiIcon name="compass" />{t("Bekijk catalogus", "Kataloğa bak")}</a>}
            help={t("Vraag het aan je leraar of schoolbeheerder.", "Öğretmenine veya okul yöneticine sor.")} />
          <KStateCard illustration="error" titleId="sc-error" title={t("Dit lukte niet", "Bu olmadı")}
            text={t("De lijst kon niet laden. Je werk is bewaard; probeer het opnieuw.", "Liste yüklenemedi. Çalışman kaydedildi; tekrar dene.")}
            action={<a className="primary-action ui-action-with-icon" href="#"><UiIcon name="refresh" />{t("Opnieuw proberen", "Tekrar dene")}</a>} />
          <KStateCard illustration="not-found" titleId="sc-404" title={t("Deze pagina bestaat niet", "Bu sayfa yok")}
            text={t("Misschien is de link oud of verkeerd getypt.", "Bağlantı eski ya da yanlış yazılmış olabilir.")}
            action={<a className="primary-action" href="#">{t("Naar de startpagina", "Ana sayfaya")}</a>} />
          <KStateCard illustration="link" titleId="sc-link" title={t("Deze link werkt niet meer", "Bu bağlantı artık çalışmıyor")}
            text={t("De link is verlopen of al gebruikt.", "Bağlantının süresi dolmuş ya da zaten kullanılmış.")}
            help={t("Vraag het aan je leraar of schoolbeheerder.", "Öğretmenine veya okul yöneticine sor.")} />
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="sc-stats">
        <h2 id="sc-stats">{t("Cijfertegels", "Sayı kutuları")}</h2>
        <div className="showcase-grid showcase-grid--4">
          <KStatTile visual={<KLevelRing level={12} progress={0.66} language={language} />} value={t("Level 12", "Seviye 12")} label="Yetkin" hint={t("340 XP tot level 13", "Seviye 13 için 340 XP")} />
          <KStatTile visual={<KIconTile icon="flame" />} value="140" label={t("XP deze week", "Bu hafta XP")} />
          <KStatTile visual={<KWeekTile />} value="3" label={t("weken op rij", "hafta üst üste")} />
          <KStatTile visual={<KIconTile icon="trophy" tone="neutral" />} value="0" label={t("nieuwe trofeeën", "yeni kupa")} neutral />
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="sc-courses">
        <h2 id="sc-courses">{t("Cursuskaarten", "Kurs kartları")}</h2>
        <div className="showcase-grid showcase-grid--3">
          <KCourseCard language={language} cover={<CourseCover courseId={courseA} />} title="Nederlands en begrijpend lezen" href="#" state="busy"
            progress={{ done: 4, total: 6 }}
            meta={[{ icon: "layers", label: t("6 lessen", "6 ders") }, { icon: "quiz", label: t("2 quizzen", "2 test") }]}
            action={<a className="primary-action" href="#">{t("Verder met les 5", "5. derse devam et")}</a>} />
          <KCourseCard language={language} cover={<CourseCover courseId={courseB} />} title="Geschiedenis en cultuur van Anatolië en de Balkan" href="#" state="new"
            progress={{ done: 0, total: 6 }}
            meta={[{ icon: "layers", label: t("6 lessen", "6 ders") }, { icon: "award", label: t("Badge", "Rozet") }]}
            action={<a className="secondary-action" href="#">{t("Beginnen", "Başla")}</a>} />
          <KCourseCard language={language} cover={<CourseCover courseId={courseC} />} title="Türkçe okuma-yazma" href="#" state="done"
            progress={{ done: 6, total: 6 }}
            award={<KMedal shape="hex" grade="gold" icon="check" size={56} />}
            meta={[{ icon: "layers", label: t("6 lessen", "6 ders") }, { icon: "certificate", label: t("Certificaat", "Sertifika") }]}
            action={<a className="secondary-action ui-action-with-icon" href="#"><UiIcon name="certificate" />{t("Bekijk certificaat", "Sertifikayı gör")}</a>} />
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="sc-lessons">
        <h2 id="sc-lessons">{t("Lesregels en voortgang", "Ders satırları ve ilerleme")}</h2>
        <div className="showcase-grid showcase-grid--2">
          <ol className="showcase-lessons">
            <KLessonRow language={language} number={3} icon="text" title="Hoofdgedachte vinden" href="#" typeLabel={t("Tekst", "Metin")} xp={10} status="done" />
            <KLessonRow language={language} number={4} icon="video" title="Signaalwoorden in een verhaal" href="#" typeLabel={t("Video", "Video")} xp={15} status="now" />
            <KLessonRow language={language} number={5} icon="pencil" title="Schrijf een samenvatting" href="#" typeLabel={t("Opdracht", "Ödev")} xp={25} status="waiting" />
            <KLessonRow language={language} number={6} icon="quiz" title="Eindquiz" typeLabel={t("Quiz", "Test")} xp={30} status="todo" />
          </ol>
          <div className="showcase-stack">
            <KProgressBar language={language} done={4} total={6} label={t("Afgeronde lessen", "Tamamlanan dersler")} />
            <KProgressBar language={language} done={0} total={8} label={t("Afgeronde lessen", "Tamamlanan dersler")} />
            <KProgressBar language={language} done={6} total={6} label={t("Afgeronde lessen", "Tamamlanan dersler")} />
            <p className="showcase-statuses">
              <KStatusText status="done">{t("Klaar", "Bitti")}</KStatusText>
              <KStatusText status="now">{t("Nu", "Şimdi")}</KStatusText>
              <KStatusText status="waiting">{t("Wacht op nakijken", "Değerlendirme bekliyor")}</KStatusText>
              <KStatusText status="warning">{t("Probeer het nog eens", "Tekrar dene")}</KStatusText>
              <KStatusText status="error">{t("Niet gelukt", "Olmadı")}</KStatusText>
              <KStatusText status="locked">{t("Nog niet open", "Henüz açık değil")}</KStatusText>
            </p>
          </div>
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="sc-rewards">
        <h2 id="sc-rewards">{t("Beloningen", "Ödüller")}</h2>
        <div className="showcase-rewards">
          <div className="showcase-row">
            <KLevelRing level={12} progress={0.66} size={96} language={language} />
            <KLevelRing level={12} progress={0.66} size={56} language={language} />
            <div><p className="showcase-strong">{t("Level 12 · Yetkin", "Seviye 12 · Yetkin")}</p><p className="showcase-muted">{t("660 van 1000 XP naar level 13", "Seviye 13 için 1000 XP'den 660")}</p></div>
          </div>
          <div className="showcase-medals">
            <KMedalItem language={language} shape="hex" grade="bronze" icon="play" name={t("Eerste les", "İlk ders")} />
            <KMedalItem language={language} shape="hex" grade="silver" icon="quiz" name={t("5 quizzen goed", "5 test doğru")} />
            <KMedalItem language={language} shape="hex" grade="gold" icon="award" name={t("Cursus afgerond", "Kurs tamamlandı")} />
            <KMedalItem language={language} shape="hex" grade="platinum" icon="flame" name={t("10 weken op rij", "10 hafta üst üste")} />
            <KMedalItem language={language} shape="hex" grade="gold" icon="star" name={t("Alle quizzen 100%", "Tüm testler %100")} earned={false} />
          </div>
          <div className="showcase-medals">
            <KMedalItem language={language} shape="shield" grade="bronze" icon="book" name="Alfabet" detail={t("van juf Elif Kaya", "Elif Kaya öğretmenden")} />
            <KMedalItem language={language} shape="shield" grade="silver" icon="star" name="Surah Al-Fatiha" detail={t("Herhaal dit voor 12 feb", "12 Şubat'tan önce tekrarla")} />
            <KMedalItem language={language} shape="shield" grade="gold" icon="pen" name={t("Voorlezen", "Sesli okuma")} detail={t("van juf Elif Kaya", "Elif Kaya öğretmenden")} />
            <KMedalItem language={language} shape="circle" grade="platinum" icon="trophy" name={t("Hele jaar", "Bütün yıl")} />
          </div>
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="sc-result">
        <h2 id="sc-result">{t("Resultaat", "Sonuç")}</h2>
        <div className="showcase-grid showcase-grid--2">
          <KResultCard language={language} passed score={7} total={8} titleId="sc-passed" title={t("Goed gedaan!", "Aferin!")}
            text={t("Je hebt 7 van 8 vragen goed.", "8 sorudan 7'sini doğru yaptın.")}
            chips={<><KChip icon="sparkle" tone="accent">+25 XP</KChip><KChip icon="trophy">{t("Nieuwe trofee: 5 quizzen goed", "Yeni kupa: 5 test doğru")}</KChip></>}
            actions={<><a className="primary-action ui-action-with-icon" href="#">{t("Volgende les", "Sonraki ders")}<UiIcon name="arrow" /></a><a className="secondary-action" href="#">{t("Antwoorden bekijken", "Cevaplara bak")}</a></>} />
          <KResultCard language={language} passed={false} score={4} total={8} titleId="sc-almost" title={t("Bijna! 4 van 8", "Az kaldı! 8'de 4")}
            text={t("Je hebt 6 goed nodig. Je hebt nog 1 poging.", "6 doğru gerekiyor. 1 hakkın daha var.")}
            status={<KStatusText status="info">{t("Poging 1 van 2 gebruikt", "2 haktan 1'i kullanıldı")}</KStatusText>}
            actions={<><a className="primary-action ui-action-with-icon" href="#"><UiIcon name="refresh" />{t("Opnieuw", "Tekrar")}</a><a className="secondary-action" href="#">{t("Les nog eens lezen", "Dersi tekrar oku")}</a></>} />
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="sc-bar">
        <h2 id="sc-bar">{t("Onderbalk van een les", "Ders alt çubuğu")}</h2>
        <div className="showcase-framed">
          <KActionBar label={t("Lesnavigatie", "Ders gezinmesi")}
            previous={<a className="secondary-action ui-action-with-icon" href="#"><UiIcon name="previous" />{t("Vorige", "Önceki")}</a>}
            position={t("Les 4 van 6", "6 dersten 4.")}
            primary={<button className="primary-action ui-action-with-icon" type="button">{t("Les afronden en verder", "Dersi bitir ve devam et")}<UiIcon name="arrow" /></button>} />
        </div>
      </section>

      <section className="showcase-section" aria-labelledby="sc-list" id="lijst">
        <h2 id="sc-list">{t("Lijst met meer-menu", "Daha fazla menülü liste")}</h2>
        <KDataList caption={t("Leerlingen", "Öğrenciler")}
          columns={[
            { key: "name", label: t("Naam", "Ad") },
            { key: "class", label: t("Klas", "Sınıf") },
            { key: "status", label: t("Status", "Durum") },
            { key: "progress", label: t("Voortgang", "İlerleme") },
            { key: "actions", label: t("Acties", "İşlemler"), hideLabelOnPhone: true },
          ]}
          rows={[
            ["Emre Aydın", "Groep 5-6", "done", t("Actief", "Aktif"), 4],
            ["Zeynep Koç", "Groep 5-6", "waiting", t("Uitgenodigd", "Davet edildi"), 0],
            ["Mehmet Bulut", "Brugklas", "info", t("Inactief", "Pasif"), 2],
          ].map(([name, klas, status, label, done]) => ({
            key: String(name),
            cells: {
              name: <span className="showcase-person"><span className="showcase-avatar" aria-hidden="true">{String(name).split(" ").map((part) => part[0]).join("")}</span><strong>{name}</strong></span>,
              class: klas,
              status: <KStatusText status={status as "done" | "waiting" | "info"}>{label}</KStatusText>,
              progress: <KProgressBar language={language} done={Number(done)} total={6} label={t(`Voortgang van ${name}`, `${name} ilerlemesi`)} />,
              actions: <span className="showcase-actions">
                <a className="secondary-action" href="#">{t("Bekijken", "Görüntüle")}</a>
                <KMoreMenu label={t(`Meer acties voor ${name}`, `${name} için daha fazla işlem`)}
                  danger={<button type="button"><UiIcon name="trash" />{t("Verwijderen", "Sil")}</button>}>
                  <button type="button"><UiIcon name="pencil" />{t("Bewerken", "Düzenle")}</button>
                  <button type="button"><UiIcon name="mail" />{t("Opnieuw uitnodigen", "Yeniden davet et")}</button>
                </KMoreMenu>
              </span>,
            },
          }))} />
      </section>
    </main>
  );
}
