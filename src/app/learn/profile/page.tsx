import Link from "next/link";
import { redirect } from "next/navigation";
import { LearnerAvatar, LearnerAwardCard } from "@/components/learner-award-card";
import { LearnerAwardSharing } from "@/components/learner-award-sharing";
import { LearnerProfilePhoto } from "@/components/learner-profile-photo";
import { LearnerShell } from "@/components/learner-shell";
import { PortalAccessNotice } from "@/components/portal-access-notice";
import { getLearnerAwardProfileStore } from "@/lib/learner-award-profile-server";
import { resolvePortalAccess } from "@/lib/portal-access";
import { getTenantContext } from "@/lib/tenant-context";

export const metadata = { title: "Mijn profiel | LMS Platform" };

export const dynamic = "force-dynamic";

export default async function LearnerProfilePage() {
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
      <h1>Mijn profiel</h1>
      <LearnerProfilePhoto name={profile.name} photoUrl={profile.photoUrl} />
      <section aria-labelledby="own-awards">
        <h2 id="own-awards">Mijn prestaties</h2>
        {profile.awards.length === 0 ? <p>Je hebt nog geen badges of certificaten behaald.</p> : (
          <ul className="learner-course-list learner-award-list">
            {profile.awards.map((award) => (
              <LearnerAwardCard key={award.id} award={award}>
                <LearnerAwardSharing awardId={award.id} initiallyShared={award.sharedWithColleagues} />
              </LearnerAwardCard>
            ))}
          </ul>
        )}
      </section>
      {profile.colleagues.length > 0 ? (
        <section className="learner-profile-section" aria-labelledby="colleague-awards">
          <h2 id="colleague-awards">Gedeelde prestaties van collega’s</h2>
          <ul className="learner-course-list">
            {profile.colleagues.map((colleague) => (
              <li key={colleague.id}>
                <Link className="learner-text-link learner-colleague-link" href={`/learn/profiles/${colleague.id}`} prefetch={false}>
                  <LearnerAvatar {...colleague} />
                  {colleague.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </LearnerShell>
  );
}
