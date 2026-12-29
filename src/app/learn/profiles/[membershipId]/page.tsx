import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LearnerClassBadges } from "@/components/learner-class-badges";
import { LearnerAwardList, LearnerProfileHero, classLine } from "@/components/learner-profile";
import { LearnerTrophyCase } from "@/components/learner-trophy-case";
import { LearnerShell } from "@/components/learner-shell";
import { UiIcon } from "@/components/ui-icon";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { readCourseCoverOrder } from "@/lib/course-cover-order";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

/** v1.4.15 (#212): profiel van een klasgenoot (via het scorebord): kop, en de beloningen als de leerling die deelt (LMS-186). */
export default async function SharedLearnerProfilePage({ params }: { params: Promise<{ membershipId: string }> }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const access = await resolvePortalAccess(getTenantContext);
  if (access.destination === "forbidden" || access.destination === "unavailable") {
    return <PortalAccessNotice reason={access.destination} />;
  }
  if (access.destination !== "/learn") redirect(access.destination);
  const { membershipId } = await params;
  const { theme } = await readInterfaceAppearance();
  let profile;
  let coverOrder;
  try {
    [profile, coverOrder] = await Promise.all([
      (await getLearnerAwardProfileStore()).getShared(access.tenant, membershipId),
      readCourseCoverOrder(access.tenant.organizationId),
    ]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/learn/profiles/[membershipId]" });
    return <PortalAccessNotice reason="unavailable" />;
  }
  if (!profile) notFound();

  return (
    <LearnerShell>
      <div className="learner-profile">
      <nav className="k-breadcrumb" aria-label={t("Kruimelpad", "İçerik yolu")}>
        <ol>
          <li><Link href="/learn/leaderboard" prefetch={false}>{t("Scorebord", "Liderlik tablosu")}</Link></li>
          <li aria-current="page">{profile.name}</li>
        </ol>
      </nav>
      <LearnerProfileHero eyebrow={t("Klasgenoot", "Sınıf arkadaşı")} name={profile.name} classLine={classLine(profile)} xp={profile.xp}
        language={language} levelId="shared-level" />
      {profile.rewards ? (
        <>
          <LearnerTrophyCase trophies={profile.rewards.trophies} language={language} headingId="shared-trophies" showLocked={false} />
          <LearnerClassBadges badges={profile.rewards.classBadges} language={language} headingId="shared-class-badges" />
          <LearnerAwardList awards={profile.rewards.awards} language={language} coverOrder={coverOrder} theme={theme} headingId="shared-awards"
            title={t("Certificaten en badges", "Sertifikalar ve rozetler")}
            empty={t("Nog geen badges of certificaten behaald.", "Henüz rozet veya sertifika kazanılmadı.")} />
        </>
      ) : (
        <p className="k-note" data-tone="info">
          <UiIcon name="lock" />
          <span>{t(`${profile.name} toont trofeeën, badges en certificaten niet aan de klas.`, `${profile.name} kupalarını, rozetlerini ve sertifikalarını sınıfa göstermiyor.`)}</span>
        </p>
      )}
      </div>
    </LearnerShell>
  );
}
