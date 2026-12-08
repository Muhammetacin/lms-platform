import { PageHeader } from "@/components/page-header";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LearnerAwardCard } from "@/components/learner-award-card";
import { LearnerClassBadges } from "@/components/learner-class-badges";
import { LearnerLevelCard } from "@/components/learner-level";
import { LearnerTrophyCase } from "@/components/learner-trophy-case";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";

export const dynamic = "force-dynamic";

export default async function SharedLearnerProfilePage({ params }: { params: Promise<{ membershipId: string }> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") {
    return <PortalAccessNotice reason={access.destination} />;
  }
  if (access.destination !== "/learn") redirect(access.destination);
  const { membershipId } = await params;
  let profile;
  try {
    profile = await (await getLearnerAwardProfileStore()).getShared(access.tenant, membershipId);
  } catch {
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!profile) notFound();

  return (
    <LearnerShell>
      <Link href="/learn/leaderboard" className="back-link" prefetch={false}>{t("← Scorebord", "← Liderlik tablosu")}</Link>
      <PageHeader title={profile.name} eyebrow={t("Leerling", "Öğrenci")} />
      <LearnerLevelCard xp={profile.xp} language={language} headingId="shared-level" />
      <section className="learner-achievements" aria-labelledby="shared-awards">
        <h2 id="shared-awards">{t("Prestaties", "Başarılar")}</h2>
        {profile.awards.length === 0 ? <p>{t("Nog geen badges of certificaten behaald.", "Henüz rozet veya sertifika kazanılmadı.")}</p> : (
          <ul className="learner-award-list">
            {profile.awards.map((award) => <LearnerAwardCard language={language} key={award.id} award={award} />)}
          </ul>
        )}
      </section>
      <LearnerClassBadges badges={profile.classBadges} language={language} headingId="shared-class-badges" />
      <LearnerTrophyCase trophies={profile.trophies} language={language} headingId="shared-trophies" />
    </LearnerShell>
  );
}
