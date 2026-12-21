import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { redirect } from "next/navigation";
import { LearnerAwardCard } from "@/components/learner-award-card";
import { LearnerClassBadges } from "@/components/learner-class-badges";
import { LearnerLevelCard } from "@/components/learner-level";
import { LearnerTrophyCase } from "@/components/learner-trophy-case";
import { LearnerProfilePhoto } from "@/components/learner-profile-photo";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import { OwnPlayfulnessSetting } from "@/components/learning-settings";
import { readLearnerLearningSettings } from "@/lib/learning-settings-server";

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
  let profile;
  let settings;
  try {
    [profile, settings] = await Promise.all([
      (await getLearnerAwardProfileStore()).getOwn(access.tenant),
      readLearnerLearningSettings(access.tenant.organizationId, access.tenant.userId),
    ]);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!profile) return <PortalAccessNotice reason="forbidden" />;

  const personalFields = [
    [t("Naam", "Ad soyad"), profile.name],
    [t("E-mailadres", "E-posta"), profile.email],
    [t("Functie", "Görev"), profile.jobTitle],
    [t("Groep", "Grup"), profile.department],
    [t("Telefoon", "Telefon"), profile.phone],
    [t("Leerlingnummer", "Öğrenci numarası"), profile.employeeNumber],
  ] as const;

  return (
    <LearnerShell profile>
      <PageHeader title={t("Mijn profiel", "Profilim")} eyebrow={t("Account", "Hesap")} />
      <LearnerLevelCard xp={profile.xp} language={language} headingId="own-level" />
      <section className="learner-personal" aria-labelledby="personal-details">
        <h2 id="personal-details">{t("Persoonlijke gegevens", "Kişisel bilgiler")}</h2>
        <LearnerProfilePhoto name={profile.name} photoUrl={profile.photoUrl} />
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
          <a className="secondary-action" href="/api/learn/export" download>{t("Mijn gegevens downloaden", "Verilerimi indir")}</a>
          {" "}<a className="learner-privacy-link" href="/privacy">{t("Privacy en cookies", "Gizlilik ve çerezler")}</a>
        </p>
      </section>
      <section className="learner-achievements" aria-labelledby="own-awards">
        <h2 id="own-awards">{t("Mijn prestaties", "Başarılarım")}</h2>
        {profile.awards.length === 0 ? <p>{t("Je hebt nog geen badges of certificaten behaald.", "Henüz rozet veya sertifika kazanmadınız.")}</p> : (
          <ul className="learner-award-list">
            {profile.awards.map((award) => <LearnerAwardCard language={language} key={award.id} award={award} />)}
          </ul>
        )}
      </section>
      <LearnerClassBadges badges={profile.classBadges} language={language} headingId="own-class-badges" />
      <LearnerTrophyCase trophies={profile.trophies} language={language} headingId="own-trophies" />
      {settings ? <OwnPlayfulnessSetting choice={settings.choice} classDefault={settings.classDefault} /> : null}
    </LearnerShell>
  );
}
