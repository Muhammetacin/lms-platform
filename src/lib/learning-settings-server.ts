import "server-only";
import { recordAuditEvent } from "@/lib/audit-event";
import { resolvePlayfulness, type Playfulness } from "@/lib/playfulness-core";

async function database() {
  return (await import("@/lib/db")).db;
}

/**
 * Kademe 2.0 (v1.4.10): instellingen voor speelsheid (per klas, leerling mag wisselen) en het scorebord
 * (per school aan/uit). Rechten worden gecontroleerd in de server actions (learning-settings-actions.ts).
 */
export async function readSchoolLearningSettings(organizationId: string) {
  const db = await database();
  const organization = await db.organization.findUnique({ where: { id: organizationId }, select: { leaderboardEnabled: true } });
  return { leaderboardEnabled: organization?.leaderboardEnabled ?? true };
}

/** De speelsheid van een leerling (eigen keuze, anders de klas) en of het scorebord aan staat. */
export async function readLearnerLearningSettings(organizationId: string, userId: string) {
  const db = await database();
  const member = await db.organizationMembership.findFirst({
    where: { organizationId, userId, active: true, role: "MEMBER" },
    select: {
      playfulnessChoice: true,
      rewardsShared: true,
      organization: { select: { leaderboardEnabled: true } },
      teamMemberships: { where: { organizationId, team: { archivedAt: null } }, select: { team: { select: { playfulness: true } } } },
    },
  });
  if (!member) return null;
  const classDefaults = member.teamMemberships.map(({ team }) => team.playfulness);
  return {
    choice: member.playfulnessChoice,
    rewardsShared: member.rewardsShared,
    classDefault: resolvePlayfulness(null, classDefaults),
    playfulness: resolvePlayfulness(member.playfulnessChoice, classDefaults),
    leaderboardEnabled: member.organization.leaderboardEnabled,
  };
}

export async function updateLeaderboardEnabled(organizationId: string, actorUserId: string, enabled: boolean) {
  const db = await database();
  return db.$transaction(async (transaction) => {
    const current = await transaction.organization.findUnique({ where: { id: organizationId }, select: { leaderboardEnabled: true } });
    if (!current) return "not_found" as const;
    if (current.leaderboardEnabled === enabled) return "unchanged" as const;
    await transaction.organization.update({ where: { id: organizationId }, data: { leaderboardEnabled: enabled } });
    await recordAuditEvent(transaction, organizationId, actorUserId, enabled ? "LEADERBOARD_ENABLED" : "LEADERBOARD_DISABLED", organizationId);
    return "saved" as const;
  });
}

/** De leerling kiest zelf; `null` = volg de klas. Alleen een actieve leerling van deze school. */
export async function updateOwnPlayfulness(organizationId: string, userId: string, choice: Playfulness | null) {
  const db = await database();
  const result = await db.organizationMembership.updateMany({
    where: { organizationId, userId, active: true, role: "MEMBER" },
    data: { playfulnessChoice: choice },
  });
  return result.count === 1 ? "saved" as const : "forbidden" as const;
}

/** LMS-186 (#265): de leerling kiest of klasgenoten zijn beloningen zien. Alleen voor zichzelf, in deze school. */
export async function updateOwnRewardsShared(organizationId: string, userId: string, shared: boolean) {
  const db = await database();
  const result = await db.organizationMembership.updateMany({
    where: { organizationId, userId, active: true, role: "MEMBER" },
    data: { rewardsShared: shared },
  });
  return result.count === 1 ? "saved" as const : "forbidden" as const;
}
