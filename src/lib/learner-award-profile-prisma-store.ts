import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { readLearnerClassBadges } from "./class-badge-prisma-store.ts";
import { isCourseId } from "./course-core.ts";
import { activeLearnerMembership, type LearnerIdentity } from "./learner-course-prisma-store.ts";
import { readMemberStats, type MemberStats } from "./learner-xp-prisma-store.ts";
import { emptyXpSources } from "./learner-trophy-core.ts";

const colleagueNameFields = { employeeName: true, user: { select: { name: true } } } as const;
const photoPresence = { select: { membershipId: true } } as const;
const awardDisplay = { id: true, kind: true, courseTitle: true, courseId: true, issuedAt: true } as const;
const awardOrder = [{ issuedAt: "desc" }, { id: "asc" }] as const;

function withTiers<T extends { id: string }>(awards: T[], stats: MemberStats | undefined) {
  return awards.map((award) => ({ ...award, tier: stats?.awardTiers.get(award.id) ?? null }));
}

/** v1.4.15 (#212): de klassen van een leerling en de naam van de school, voor de kop van het profiel. */
async function readClassLine(transaction: Prisma.TransactionClient, organizationId: string, membershipId: string) {
  const [teams, organization] = await Promise.all([
    transaction.team.findMany({
      where: { organizationId, archivedAt: null, memberships: { some: { organizationId, membershipId } } },
      select: { name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    transaction.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
  ]);
  return { classNames: teams.map(({ name }) => name), schoolName: organization?.name ?? "" };
}

function displayName(member: { employeeName: string | null; user: { name: string | null } }) {
  return member.employeeName || member.user.name || "Collega";
}

export function createLearnerAwardProfileStore(db: PrismaClient) {
  return {
    getOwn(identity: LearnerIdentity) {
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return null;
        const [awards, ownProfile, [stats], classBadges, classLine] = await Promise.all([
          transaction.courseAward.findMany({
            where: { organizationId: identity.organizationId, membershipId: member.id },
            select: awardDisplay,
            orderBy: [...awardOrder],
          }),
          transaction.organizationMembership.findUniqueOrThrow({
            where: { id: member.id },
            select: {
              employeeName: true,
              user: { select: { name: true, email: true } },
              jobTitle: true, department: true, phone: true, employeeNumber: true,
              profilePhoto: photoPresence,
            },
          }),
          readMemberStats(transaction, identity.organizationId, { membershipId: member.id }),
          readLearnerClassBadges(transaction, identity.organizationId, member.id),
          readClassLine(transaction, identity.organizationId, member.id),
        ]);
        return {
          ...classLine,
          awards: withTiers(awards, stats),
          classBadges,
          xp: stats?.xp ?? 0,
          trophies: stats?.trophies ?? [],
          photoUrl: ownProfile.profilePhoto ? photoPath(member.id) : undefined,
          name: displayName(ownProfile),
          email: ownProfile.user.email,
          jobTitle: ownProfile.jobTitle,
          department: ownProfile.department,
          phone: ownProfile.phone,
          employeeNumber: ownProfile.employeeNumber,
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    /** v1.4.12 (#209): welkomstkop en tegels van Mijn cursussen: voornaam, level, XP deze week, weken op rij. */
    getHome(identity: LearnerIdentity, now?: Date) {
      return db.$transaction(async (transaction) => {
        const member = await activeLearnerMembership(transaction, identity);
        if (!member) return null;
        const [profile, [stats]] = await Promise.all([
          transaction.organizationMembership.findUniqueOrThrow({ where: { id: member.id }, select: colleagueNameFields }),
          readMemberStats(transaction, identity.organizationId, { membershipId: member.id, now }),
        ]);
        const name = profile.employeeName || profile.user.name || "";
        return {
          firstName: name.trim().split(/\s+/)[0] ?? "",
          xp: stats?.xp ?? 0,
          weekXp: stats?.weekXp ?? 0,
          activeWeeks: stats?.activeWeeks ?? 0,
          /** Graad per cursusbeloning (brons/zilver/goud), alleen als de cursus quizzen heeft. */
          awardTiers: Object.fromEntries(stats?.awardTiers ?? []) as Record<string, "BRONZE" | "SILVER" | "GOLD">,
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    /**
     * Kademe 2.0 (v1.4.10, keuze 4): het scorebord toont alleen de eigen klas; een leerling in twee klassen krijgt
     * een scorebord per klas. Staat het scorebord voor de school uit, dan is `enabled` false en zijn er geen klassen.
     */
    getLeaderboard(identity: LearnerIdentity, now?: Date) {
      const { organizationId } = identity;
      return db.$transaction(async (transaction) => {
        const viewer = await activeLearnerMembership(transaction, identity);
        if (!viewer) return null;
        const organization = await transaction.organization.findUnique({ where: { id: organizationId }, select: { leaderboardEnabled: true, classbookEnabled: true } });
        if (!organization?.leaderboardEnabled) return { viewerId: viewer.id, enabled: false, classes: [] };
        const allTeams = await transaction.team.findMany({
          // v1.4.20: gearchiveerde klassen hebben geen scorebord meer.
          where: { organizationId, archivedAt: null, memberships: { some: { organizationId, membershipId: viewer.id } } },
          select: {
            id: true, name: true, leaderboardEnabled: true,
            memberships: {
              where: { organizationId, membership: { active: true, role: "MEMBER" } },
              select: { membershipId: true },
            },
          },
          orderBy: [{ name: "asc" }, { id: "asc" }],
        });
        // v1.4.20: de school kan het scorebord ook per klas uitzetten; staat het voor al je klassen uit, dan is het uit.
        const teams = allTeams.filter((team) => team.leaderboardEnabled);
        if (allTeams.length > 0 && teams.length === 0) return { viewerId: viewer.id, enabled: false, classes: [] };
        if (teams.length === 0) return { viewerId: viewer.id, enabled: true, classes: [] };
        // Only the classmates (the viewer is one of them): deriving XP for the whole school blocks the server for everyone.
        const stats = await readMemberStats(transaction, organizationId, {
          membershipId: { in: [...new Set(teams.flatMap((team) => team.memberships.map(({ membershipId }) => membershipId)))] }, now,
        });
        const viewerStats = stats.find((entry) => entry.membershipId === viewer.id);
        const xpById = new Map(stats.filter(({ xp }) => xp > 0).map((entry) => [entry.membershipId, entry]));
        const members = await transaction.organizationMembership.findMany({
          where: { organizationId, id: { in: [...xpById.keys()] } },
          select: { id: true, ...colleagueNameFields },
        });
        const names = new Map(members.map((member) => [member.id, displayName(member)]));
        return {
          viewerId: viewer.id,
          enabled: true,
          /** v1.4.16 (#213): XP van de kijker deze week, per bron (kaart "Jouw week"). */
          /** LMS-181 (#260): vermeld op het scorebord dat aanwezigheid niet meetelt. */
          classbookEnabled: organization.classbookEnabled,
          viewerWeek: { xp: viewerStats?.weekXp ?? 0, boardXp: viewerStats?.board.weekXp ?? 0, sources: viewerStats?.weekSources ?? emptyXpSources() },
          classes: teams.map((team) => ({
            id: team.id,
            name: team.name,
            members: team.memberships.flatMap(({ membershipId }) => {
              const entry = xpById.get(membershipId);
              return entry ? [{ id: membershipId, name: names.get(membershipId) ?? "Collega", xp: entry.xp, board: entry.board }] : [];
            }),
          })),
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },

    /**
     * LMS-186 (#265): het profiel van een klasgenoot. Alleen wie samen in een actieve klas zit, ziet naam, klas en level.
     * Trofeeën, badges en certificaten alleen als de leerling ze deelt (`rewards` is anders null); de notitie
     * van de leraar bij een klasbadge nooit.
     */
    getShared(identity: LearnerIdentity, membershipId: string) {
      if (!isCourseId(membershipId)) return Promise.resolve(null);
      const organizationId = identity.organizationId;
      return db.$transaction(async (transaction) => {
        const viewer = await activeLearnerMembership(transaction, identity);
        if (!viewer) return null;
        const colleague = await transaction.organizationMembership.findFirst({
          where: { id: membershipId, organizationId, active: true, role: "MEMBER" },
          select: { ...colleagueNameFields, rewardsShared: true, _count: { select: { courseAwards: { where: { organizationId } } } } },
        });
        if (!colleague) return null;
        const commonClasses = await transaction.team.findMany({
          where: {
            organizationId, archivedAt: null,
            AND: [viewer.id, membershipId].map((id) => ({ memberships: { some: { organizationId, membershipId: id } } })),
          },
          select: { name: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
        });
        if (commonClasses.length === 0) return null;
        const [[stats], organization] = await Promise.all([
          readMemberStats(transaction, organizationId, { membershipId }),
          transaction.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
        ]);
        if (colleague._count.courseAwards === 0 && !stats?.xp) return null;
        const profile = {
          classNames: commonClasses.map(({ name }) => name),
          schoolName: organization?.name ?? "",
          name: displayName(colleague),
          xp: stats?.xp ?? 0,
        };
        if (!colleague.rewardsShared) return { ...profile, rewards: null };
        const [awards, classBadges] = await Promise.all([
          transaction.courseAward.findMany({ where: { organizationId, membershipId }, select: awardDisplay, orderBy: [...awardOrder] }),
          readLearnerClassBadges(transaction, organizationId, membershipId),
        ]);
        return {
          ...profile,
          rewards: {
            awards: withTiers(awards, stats),
            classBadges: classBadges.map((badge) => ({ ...badge, note: null })),
            trophies: (stats?.trophies ?? []).filter((trophy) => trophy.earned),
          },
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    },
  };
}

function photoPath(membershipId: string) {
  return `/api/learn/profile/photo?member=${membershipId}`;
}
