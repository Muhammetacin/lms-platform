import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import { KIconTile } from "@/components/kademe-ui";
import { LearnerAwardList, LearnerProfileHero, LearnerProfileTiles, classLine } from "@/components/learner-profile";
import { UiIcon } from "@/components/ui-icon";
import { readCourseCoverOrder } from "@/lib/course-cover-order";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import { LearnerClassBadges } from "@/components/learner-class-badges";
import { LearnerTrophyCase } from "@/components/learner-trophy-case";
import { LearnerProfilePhoto } from "@/components/learner-profile-photo";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import { OwnPlayfulnessSetting, OwnRewardsSharedSetting } from "@/components/learning-settings";
import { readLearnerLearningSettings } from "@/lib/learning-settings-server";
import { logFailure } from "@/lib/log-failure";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Mijn profiel | Kademe", "Profilim | Kademe") };
}

export const dynamic = "force-dynamic";

export default async function LearnerProfilePage() {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") {
    return <PortalAccessNotice reason={access.destination} />;
  }
  if (access.destination !== "/learn") redirect(access.destination);
  const { theme } = await readInterfaceAppearance();
  let profile;
  let settings;
  let coverOrder;
  try {
    [profile, settings, coverOrder] = await Promise.all([
      (await getLearnerAwardProfileStore()).getOwn(access.tenant),
      readLearnerLearningSettings(access.tenant.organizationId, access.tenant.userId),
      readCourseCoverOrder(access.tenant.organizationId),
    ]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/profile" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!profile) return <PortalAccessNotice reason="forbidden" />;

  const personalFields = [
    [t("Naam", "Ad soyad"), profile.name],
    [t("E-mailadres", "E-posta"), profile.email],
    [t("Functie", "Görev"), profile.jobTitle],
    [t("Groep", "Grup"), profile.department],
    [t("Telefoon", "Telefon"), profile.phone],
    [t("Lidnummer", "Üye numarası"), profile.employeeNumber],
  ] as const;

  return (
    <LearnerShell profile>
      <div className="learner-profile">
      <LearnerProfileHero eyebrow={t("Mijn profiel", "Profilim")} name={profile.name} classLine={classLine(profile)} xp={profile.xp} language={language} levelId="own-level"
        photo={(text) => <LearnerProfilePhoto name={profile.name} photoUrl={profile.photoUrl}>{text}</LearnerProfilePhoto>} />
      <LearnerProfileTiles language={language} trophies={profile.trophies} classBadges={profile.classBadges.length} awards={profile.awards.length} />
      <LearnerTrophyCase trophies={profile.trophies} language={language} headingId="own-trophies" />
      <LearnerClassBadges badges={profile.classBadges} language={language} headingId="own-class-badges" />
      <LearnerAwardList awards={profile.awards} language={language} coverOrder={coverOrder} theme={theme} headingId="own-awards"
        title={t("Certificaten en badges", "Sertifikalar ve rozetler")}
        empty={t("Je hebt nog geen badges of certificaten behaald. Rond een cursus af om er een te halen.", "Henüz rozet veya sertifika kazanmadın. Bir kursu bitirerek kazanabilirsin.")} />
      {settings ? <OwnRewardsSharedSetting shared={settings.rewardsShared} /> : null}
      {settings ? <OwnPlayfulnessSetting choice={settings.choice} classDefault={settings.classDefault} /> : null}
      <details className="profile-data">
        <summary>
          <KIconTile icon="settings" tone="neutral" size={40} />
          <span className="profile-data-title">
            <span>{t("Mijn gegevens", "Bilgilerim")}</span>
            <span className="profile-data-hint">{t("Naam, e-mailadres, downloaden en privacy", "Ad, e-posta, indirme ve gizlilik")}</span>
          </span>
          <span className="profile-data-chevron" aria-hidden="true"><UiIcon name="next" /></span>
        </summary>
        <section className="learner-personal" aria-labelledby="personal-details">
          <h2 id="personal-details" className="k-visually-hidden">{t("Persoonlijke gegevens", "Kişisel bilgiler")}</h2>
          <div className="learner-personal-fields">
            {personalFields.map(([label, value]) => (
              <div className="learner-personal-field" key={label}>
                <span aria-hidden="true">{label}</span>
                <span className="learner-personal-value" role="textbox" aria-label={label} aria-readonly="true" aria-disabled="true">
                  {value ?? "—"}
                </span>
              </div>
            ))}
          </div>
          <p>{t("Klopt er iets niet? Vraag je schoolbeheerder om het aan te passen.", "Bir bilgi yanlışsa düzeltilmesi için okul yöneticinize bildirin.")}</p>
          <p className="learner-data-export">
            <a className="secondary-action ui-action-with-icon" href="/api/learn/export" download><UiIcon name="download" />{t("Mijn gegevens downloaden", "Verilerimi indir")}</a>
            {" "}<a className="learner-privacy-link" href="/privacy">{t("Privacy en cookies", "Gizlilik ve çerezler")}</a>
          </p>
        </section>
      </details>
      </div>
    </LearnerShell>
  );
}
