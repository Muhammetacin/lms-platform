import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerAwardCard } from "@/components/learner-award-card";
import { LearnerAwardSharing } from "@/components/learner-award-sharing";
import { LearnerProfilePhoto } from "@/components/learner-profile-photo";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Mijn profiel | LMS Platform", "Profilim | LMS Platform") };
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
  try {
    profile = await (await getLearnerAwardProfileStore()).getOwn(access.tenant);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!profile) return <PortalAccessNotice reason="forbidden" />;

  return (
    <LearnerShell profile>
      <PageHeader title={t("Mijn profiel", "Profilim")} eyebrow={t("Account", "Hesap")} />
      <LearnerProfilePhoto name={profile.name} photoUrl={profile.photoUrl} />
      <section aria-labelledby="own-awards">
        <h2 id="own-awards">{t("Mijn prestaties", "Başarılarım")}</h2>
        {profile.awards.length === 0 ? <p>{t("Je hebt nog geen badges of certificaten behaald.", "Henüz rozet veya sertifika kazanmadınız.")}</p> : (
          <ul className="learner-course-list learner-award-list">
            {profile.awards.map((award) => (
              <LearnerAwardCard language={language} key={award.id} award={award}>
                <LearnerAwardSharing awardId={award.id} initiallyShared={award.sharedWithColleagues} />
              </LearnerAwardCard>
            ))}
          </ul>
        )}
      </section>
      <section className="learner-profile-section" aria-labelledby="colleague-awards">
        <h2 id="colleague-awards">{t("Gedeelde prestaties van collega’s", "Çalışma arkadaşlarının paylaşılan başarıları")}</h2>
        <Link className="learner-text-link" href="/learn/leaderboard" prefetch={false}>{t("Bekijk het scorebord", "Liderlik tablosunu aç")}</Link>
      </section>
    </LearnerShell>
  );
}
