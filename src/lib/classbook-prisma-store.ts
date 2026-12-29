import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { recordAuditEvent } from "./audit-event.ts";
import {
  canRecordAttendance,
  classAttendanceStatuses,
  dateFromIso,
  isoDateOf,
  schoolYearStart,
  type ClassSessionView,
} from "./classbook-core.ts";
import type { ClassbookStore } from "./classbook-handlers.ts";
import { accessibleCourseWhere } from "./learner-course-prisma-store.ts";
import { ownTeamWhere } from "./team-scope.ts";

/** LMS-163 (#194): klasboek in PostgreSQL. Elke query is afgeschermd per school; met `ownUserId` ook per klas van die gebruiker (team-scope.ts). */

const memberSelect = { id: true, employeeName: true, user: { select: { name: true, email: true } } } as const;

function memberName(member: { employeeName: string | null; user: { name: string | null; email: string } }) {
  return member.employeeName?.trim() || member.user.name?.trim() || member.user.email;
}

const moduleSelect = { id: true, title: true, course: { select: { title: true, status: true } } } as const;

const sessionSelect = {
  id: true, teamId: true, date: true, startTime: true, topic: true, summary: true, homework: true, attendanceTakenAt: true,
  homeworkModule: { select: moduleSelect },
  attendance: { select: { membershipId: true, status: true, note: true, membership: { select: memberSelect } } },
} as const;

type SessionRow = Prisma.ClassSessionGetPayload<{ select: typeof sessionSelect }>;

function toView(row: SessionRow): ClassSessionView {
  return {
    id: row.id,
    teamId: row.teamId,
    date: isoDateOf(row.date),
    startTime: row.startTime,
    topic: row.topic,
    summary: row.summary,
    homework: row.homework,
    homeworkModule: row.homeworkModule && { id: row.homeworkModule.id, title: row.homeworkModule.title, courseTitle: row.homeworkModule.course.title },
    attendanceTakenAt: row.attendanceTakenAt?.toISOString() ?? null,
    attendance: row.attendance
      .map((entry) => ({ membershipId: entry.membershipId, name: memberName(entry.membership), status: entry.status, note: entry.note }))
      .sort((a, b) => a.name.localeCompare(b.name, "nl")),
  };
}

const sessionOrder = [{ date: "asc" }, { startTime: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }] as const satisfies Prisma.ClassSessionOrderByWithRelationInput[];

/** Locks a lesson of the organization so that saves of one lesson run one after another. */
async function lockSession(transaction: Prisma.TransactionClient, organizationId: string, sessionId: string, ownUserId?: string) {
  const own = await transaction.classSession.findFirst({ where: { id: sessionId, organizationId, team: ownTeamWhere(ownUserId) }, select: { id: true } });
  if (!own) return null;
  const rows = await transaction.$queryRaw<Array<{ teamId: string; date: Date; attendanceTakenAt: Date | null; homeworkModuleId: string | null }>>`
    SELECT "teamId", "date", "attendanceTakenAt", "homeworkModuleId" FROM "ClassSession"
    WHERE "id" = ${sessionId}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
  return rows[0] ?? null;
}

/** Modules that homework of this klas can point to: those of the courses assigned to the klas. */
function teamModuleWhere(organizationId: string, teamId: string) {
  return { organizationId, course: { teamAssignments: { some: { teamId } } } } satisfies Prisma.CourseModuleWhereInput;
}

async function isTeamModule(transaction: Prisma.TransactionClient, organizationId: string, teamId: string, id: string) {
  return await transaction.courseModule.findFirst({ where: { ...teamModuleWhere(organizationId, teamId), id }, select: { id: true } }) !== null;
}

export function createPrismaClassbookStore(db: PrismaClient, ownUserId?: string): ClassbookStore {
  return {
    async isEnabled(organizationId) {
      const organization = await db.organization.findUnique({ where: { id: organizationId }, select: { classbookEnabled: true } });
      return organization?.classbookEnabled === true;
    },

    async listTeams(organizationId) {
      return db.team.findMany({ where: { organizationId, archivedAt: null, ...ownTeamWhere(ownUserId) }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true } });
    },

    async teamWeek(organizationId, teamId, weekStart, weekEnd) {
      const team = await db.team.findFirst({ where: { id: teamId, organizationId, ...ownTeamWhere(ownUserId) }, select: { id: true, name: true } });
      if (!team) return null;
      const [members, sessions, modules] = await Promise.all([
        db.teamMembership.findMany({
          where: { organizationId, teamId, membership: { active: true, role: "MEMBER" } },
          select: { membership: { select: memberSelect } },
        }),
        db.classSession.findMany({
          where: { organizationId, teamId, date: { gte: dateFromIso(weekStart), lte: dateFromIso(weekEnd) } },
          orderBy: sessionOrder,
          select: sessionSelect,
        }),
        db.courseModule.findMany({
          where: teamModuleWhere(organizationId, teamId),
          orderBy: [{ course: { title: "asc" } }, { courseId: "asc" }, { position: "asc" }],
          select: moduleSelect,
        }),
      ]);
      return {
        team,
        week: { start: weekStart, end: weekEnd },
        learners: members
          .map(({ membership }) => ({ membershipId: membership.id, name: memberName(membership) }))
          .sort((a, b) => a.name.localeCompare(b.name, "nl")),
        sessions: sessions.map(toView),
        modules: modules.map(({ id, title, course }) => ({ id, title, courseTitle: course.title, published: course.status === "PUBLISHED" })),
      };
    },

    async createSession(organizationId, userId, teamId, input) {
      return db.$transaction(async (transaction) => {
        // v1.4.20: in een gearchiveerde klas komen geen nieuwe lessen meer.
        const team = await transaction.team.findFirst({ where: { id: teamId, organizationId, archivedAt: null, ...ownTeamWhere(ownUserId) }, select: { id: true } });
        if (!team) return { kind: "not_found" as const };
        if (input.homeworkModuleId && !await isTeamModule(transaction, organizationId, teamId, input.homeworkModuleId)) return { kind: "invalid_module" as const };
        const row = await transaction.classSession.create({
          data: { ...input, date: dateFromIso(input.date), organizationId, teamId, createdById: userId },
          select: sessionSelect,
        });
        await recordAuditEvent(transaction, organizationId, userId, "CLASS_SESSION_CREATED", row.id, teamId);
        return { kind: "saved" as const, session: toView(row) };
      });
    },

    async updateSession(organizationId, userId, sessionId, input, today) {
      return db.$transaction(async (transaction) => {
        const current = await lockSession(transaction, organizationId, sessionId, ownUserId);
        if (!current) return { kind: "not_found" as const };
        // A lesson with attendance cannot move to a day that has not come yet.
        if (current.attendanceTakenAt && input.date > today) return { kind: "future_attendance" as const };
        // An unchanged module stays valid when the course is no longer assigned to the klas.
        if (input.homeworkModuleId && input.homeworkModuleId !== current.homeworkModuleId
          && !await isTeamModule(transaction, organizationId, current.teamId, input.homeworkModuleId)) return { kind: "invalid_module" as const };
        const row = await transaction.classSession.update({
          where: { id: sessionId },
          data: { ...input, date: dateFromIso(input.date), updatedById: userId },
          select: sessionSelect,
        });
        await recordAuditEvent(transaction, organizationId, userId, "CLASS_SESSION_UPDATED", sessionId, current.teamId);
        return { kind: "saved" as const, session: toView(row) };
      });
    },

    async findSession(organizationId, sessionId) {
      const row = await db.classSession.findFirst({ where: { id: sessionId, organizationId, team: ownTeamWhere(ownUserId) }, select: { attendanceTakenAt: true } });
      return row ? { recorded: row.attendanceTakenAt !== null } : null;
    },

    async deleteSession(organizationId, userId, sessionId, options) {
      return db.$transaction(async (transaction) => {
        const current = await lockSession(transaction, organizationId, sessionId, ownUserId);
        if (!current) return "not_found" as const;
        if (current.attendanceTakenAt && !options.allowRecorded) return "recorded" as const;
        await transaction.classSession.delete({ where: { id: sessionId } });
        await recordAuditEvent(transaction, organizationId, userId, "CLASS_SESSION_DELETED", sessionId, current.teamId);
        return "deleted" as const;
      });
    },

    async recordAttendance(organizationId, userId, sessionId, entries, today) {
      return db.$transaction(async (transaction) => {
        // Lock order klas -> les, like deleting a klas: the klas cannot be deleted while attendance is being saved.
        const target = await transaction.classSession.findFirst({ where: { id: sessionId, organizationId }, select: { teamId: true } });
        if (!target) return { kind: "not_found" as const };
        await transaction.$queryRaw`SELECT "id" FROM "Team" WHERE "id" = ${target.teamId}::uuid AND "organizationId" = ${organizationId}::uuid FOR SHARE`;
        const current = await lockSession(transaction, organizationId, sessionId, ownUserId);
        if (!current || current.teamId !== target.teamId) return { kind: "not_found" as const };
        if (!canRecordAttendance(isoDateOf(current.date), new Date(`${today}T12:00:00Z`))) return { kind: "future_session" as const };
        const ids = entries.map((entry) => entry.membershipId);
        // Only learners of the klas, or learners that already have a row here (they may have left the klas since).
        const [inTeam, existing] = await Promise.all([
          transaction.teamMembership.findMany({
            where: { organizationId, teamId: current.teamId, membershipId: { in: ids }, membership: { active: true, role: "MEMBER" } },
            select: { membershipId: true },
          }),
          transaction.classAttendance.findMany({ where: { organizationId, sessionId, membershipId: { in: ids } }, select: { membershipId: true } }),
        ]);
        const allowed = new Set([...inTeam, ...existing].map(({ membershipId }) => membershipId));
        if (ids.some((id) => !allowed.has(id))) return { kind: "invalid_learners" as const };
        for (const entry of entries) {
          await transaction.classAttendance.upsert({
            where: { sessionId_membershipId: { sessionId, membershipId: entry.membershipId } },
            create: { sessionId, organizationId, membershipId: entry.membershipId, status: entry.status, note: entry.note, recordedById: userId },
            update: { status: entry.status, note: entry.note, recordedById: userId },
          });
        }
        const row = await transaction.classSession.update({
          where: { id: sessionId },
          data: current.attendanceTakenAt ? { updatedById: userId } : { attendanceTakenAt: new Date(), updatedById: userId },
          select: sessionSelect,
        });
        await recordAuditEvent(transaction, organizationId, userId, "CLASS_ATTENDANCE_RECORDED", sessionId, current.teamId);
        return { kind: "saved" as const, session: toView(row) };
      });
    },

    async learnerWeek(organizationId, userId, weekStart, weekEnd, today) {
      const membership = await db.organizationMembership.findFirst({
        where: { organizationId, userId, active: true, role: "MEMBER" },
        select: { id: true, teamMemberships: { select: { team: { select: { id: true, name: true } } } } },
      });
      if (!membership) return null;
      const teams = membership.teamMemberships.map(({ team }) => team).sort((a, b) => a.name.localeCompare(b.name, "nl"));
      const from = schoolYearStart(today);
      const [sessions, yearRows] = await Promise.all([
        db.classSession.findMany({
          where: {
            organizationId,
            date: { gte: dateFromIso(weekStart), lte: dateFromIso(weekEnd) },
            // Lessons of the learner's classes, plus earlier lessons he attended in a class he has left.
            OR: [{ teamId: { in: teams.map((team) => team.id) } }, { attendance: { some: { membershipId: membership.id } } }],
          },
          orderBy: sessionOrder,
          select: {
            id: true, date: true, startTime: true, topic: true, summary: true, homework: true, homeworkModuleId: true,
            team: { select: { id: true, name: true } },
            attendance: { where: { membershipId: membership.id }, select: { status: true, note: true } },
          },
        }),
        db.classAttendance.groupBy({
          by: ["status"],
          where: { organizationId, membershipId: membership.id, session: { date: { gte: dateFromIso(from), lte: dateFromIso(today) } } },
          _count: { _all: true },
        }),
      ]);
      const moduleIds = sessions.flatMap(({ homeworkModuleId }) => homeworkModuleId ?? []);
      const modules = moduleIds.length ? await db.courseModule.findMany({
        where: { id: { in: moduleIds }, course: accessibleCourseWhere({ organizationId, userId }) },
        select: { id: true, title: true, courseId: true },
      }) : [];
      const counts = Object.fromEntries(classAttendanceStatuses.map((status) => [status, 0])) as Record<(typeof classAttendanceStatuses)[number], number>;
      for (const row of yearRows) counts[row.status] = row._count._all;
      return {
        week: { start: weekStart, end: weekEnd },
        today,
        teams,
        sessions: sessions.map((session) => ({
          id: session.id,
          team: session.team,
          date: isoDateOf(session.date),
          startTime: session.startTime,
          topic: session.topic,
          summary: session.summary,
          homework: session.homework,
          homeworkModule: modules.find(({ id }) => id === session.homeworkModuleId) ?? null,
          attendance: session.attendance[0] ?? null,
        })),
        schoolYear: { from, counts },
      };
    },
  };
}
