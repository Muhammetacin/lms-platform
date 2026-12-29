import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { readLessonActivity } from "./learning-progress-prisma-store.ts";
import { levelForXp } from "./learner-xp-core.ts";
import { ownClassMemberWhere, ownTeamWhere } from "./team-scope.ts";
import { readMemberXp } from "./learner-xp-prisma-store.ts";

export type MemberSummary = {
  /** Actieve (niet gearchiveerde) klassen, alfabetisch. */
  classes: Array<{ id: string; name: string }>;
  memberSince: Date;
  /** Alleen voor een leerling: XP en level. */
  learner: { xp: number; level: number } | null;
  /** Alleen voor een leerling: gepubliceerde cursussen die hij volgt of toegewezen kreeg, met afgeronde lessen. */
  courses: Array<{ id: string; title: string; completed: number; total: number }>;
};

/**
 * Kademe 2.0 (v1.4.20, #215): samenvatting voor de pagina van één persoon in het beheer (klassen, lid sinds,
 * level en cursusvoortgang). Alleen voor personeel met het recht leerlingen te bekijken; de pagina controleert dat.
 * Met `ownUserId` alleen die gebruiker zelf en de leden van zijn klassen (team-scope.ts).
 */
export function readMemberSummary(db: PrismaClient, organizationId: string, membershipId: string, ownUserId?: string): Promise<MemberSummary | null> {
  return db.$transaction(async (transaction) => {
    const member = await transaction.organizationMembership.findFirst({
      where: { id: membershipId, organizationId, ...(ownUserId ? { OR: [{ userId: ownUserId }, ownClassMemberWhere(ownUserId)] } : {}) },
      select: {
        id: true, role: true, createdAt: true,
        teamMemberships: {
          where: { organizationId, team: { archivedAt: null, ...ownTeamWhere(ownUserId) } },
          select: { team: { select: { id: true, name: true } } },
        },
      },
    });
    if (!member) return null;
    const classes = member.teamMemberships.map(({ team }) => team).sort((a, b) => a.name.localeCompare(b.name, "nl") || a.id.localeCompare(b.id));
    if (member.role !== "MEMBER") return { classes, memberSince: member.createdAt, learner: null, courses: [] };

    const assignment = { some: { membership: { is: { id: membershipId, organizationId } } } };
    const courses = await transaction.course.findMany({
      where: {
        organizationId,
        status: "PUBLISHED",
        OR: [
          { memberAssignments: assignment },
          { teamAssignments: { some: { team: { memberships: assignment } } } },
          { enrollments: assignment },
        ],
      },
      select: { id: true, title: true },
      orderBy: [{ title: "asc" }, { id: "asc" }],
      take: 50,
    });
    const [activity, [xp]] = await Promise.all([
      readLessonActivity(transaction, organizationId, courses.map(({ id }) => id), [membershipId]),
      readMemberXp(transaction, organizationId, { membershipId }),
    ]);
    const total = xp?.xp ?? 0;
    return {
      classes,
      memberSince: member.createdAt,
      learner: { xp: total, level: levelForXp(total) },
      courses: courses.map((course) => {
        const entry = activity.get(course.id);
        return { ...course, completed: entry?.completedByMember.get(membershipId)?.size ?? 0, total: entry?.lessons.length ?? 0 };
      }),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
