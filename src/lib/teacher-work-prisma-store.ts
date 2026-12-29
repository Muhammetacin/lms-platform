import type { PrismaClient } from "../generated/prisma/client.ts";
import { classBadgeReviewHorizon } from "./class-badge-core.ts";
import { dateFromIso } from "./classbook-core.ts";
import { ownClassMemberWhere, ownTeamWhere } from "./team-scope.ts";

/**
 * Kademe 2.0 (v1.4.13, #215a): werk voor de leraar. "Vandaag" (lessen van vandaag in het klasboek) en "Te doen"
 * (opdrachten en open vragen nakijken, klasbadges verlengen, conceptcursussen), plus de lijst op de pagina Nakijken.
 * Alleen actieve leerlingen van de eigen school tellen; niets komt uit een andere school.
 * Met `ownUserId` alleen de klassen van die gebruiker (team-scope.ts).
 */

export type ReviewTab = "pending" | "approved" | "rejected";

export function parseReviewTab(value: string | string[] | undefined): ReviewTab {
  return value === "goedgekeurd" ? "approved" : value === "teruggestuurd" ? "rejected" : "pending";
}

export const reviewTabSlug: Record<ReviewTab, string | null> = { pending: null, approved: "goedgekeurd", rejected: "teruggestuurd" };

/** Hoeveel nagekeken inzendingen de tabbladen Goedgekeurd en Teruggestuurd hoogstens tonen. */
export const REVIEW_HISTORY_LIMIT = 30;

/** v2.0.46: hoeveel wachtende inzendingen er per keer bij komen, en hoeveel er hoogstens op één pagina staan. */
export const REVIEW_PAGE_SIZE = 50;
export const REVIEW_PAGE_MAX = 500;

export function parseReviewLimit(value: string | string[] | undefined): number {
  const pages = Math.ceil(Number(value) / REVIEW_PAGE_SIZE);
  return Math.min(REVIEW_PAGE_MAX, Math.max(1, pages || 1) * REVIEW_PAGE_SIZE);
}

const memberNameFields = { employeeName: true, user: { select: { name: true, email: true } } } as const;

function memberName(member: { employeeName: string | null; user: { name: string | null; email: string } }) {
  return member.employeeName || member.user.name || member.user.email;
}

export type TeacherToDo = { tasks: number; quizzes: number; badges: number; drafts: number };

export type TodaySession = { id: string; teamId: string; teamName: string; startTime: string | null; topic: string; attendanceTaken: boolean };

export type ReviewItem = {
  kind: "task" | "quiz";
  id: string;
  learner: string;
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  createdAt: Date;
  text: string | null;
  feedback: string | null;
  reviewedAt: Date | null;
};

export function createTeacherWorkStore(db: PrismaClient, ownUserId?: string) {
  const activeLearner = { active: true, role: "MEMBER" as const, ...ownClassMemberWhere(ownUserId) };
  const pendingTaskWhere = (organizationId: string) => ({
    organizationId, status: "PENDING" as const, membership: activeLearner,
  });
  const pendingQuizWhere = (organizationId: string) => ({
    organizationId, pendingReview: true, membership: activeLearner,
  });

  return {
    /** Teller in de zijbalk: opdrachten en quizzen met open vragen die op de leraar wachten. */
    async reviewCount(organizationId: string) {
      const [tasks, quizzes] = await Promise.all([
        db.taskSubmission.count({ where: pendingTaskWhere(organizationId) }),
        db.quizAttempt.count({ where: pendingQuizWhere(organizationId) }),
      ]);
      return tasks + quizzes;
    },

    async toDo(organizationId: string, now: Date): Promise<TeacherToDo> {
      const [tasks, quizzes, badges, drafts] = await Promise.all([
        db.taskSubmission.count({ where: pendingTaskWhere(organizationId) }),
        db.quizAttempt.count({ where: pendingQuizWhere(organizationId) }),
        db.classBadgeAward.count({
          where: {
            organizationId, revokedAt: null, renewalDeclinedAt: null,
            expiresAt: { not: null, lte: classBadgeReviewHorizon(now) },
            membership: activeLearner,
          },
        }),
        db.course.count({ where: { organizationId, status: "DRAFT" } }),
      ]);
      return { tasks, quizzes, badges, drafts };
    },

    /** Lessen van vandaag in het klasboek; leeg als de module uitstaat. */
    async today(organizationId: string, today: string): Promise<TodaySession[]> {
      const organization = await db.organization.findUnique({ where: { id: organizationId }, select: { classbookEnabled: true } });
      if (!organization?.classbookEnabled) return [];
      const sessions = await db.classSession.findMany({
        where: { organizationId, date: dateFromIso(today), team: ownTeamWhere(ownUserId) },
        select: { id: true, teamId: true, startTime: true, topic: true, attendanceTakenAt: true, team: { select: { name: true } } },
        orderBy: [{ startTime: { sort: "asc", nulls: "last" } }, { team: { name: "asc" } }, { id: "asc" }],
      });
      return sessions.map((session) => ({
        id: session.id, teamId: session.teamId, teamName: session.team.name, startTime: session.startTime,
        topic: session.topic, attendanceTaken: session.attendanceTakenAt !== null,
      }));
    },

    async reviewList(organizationId: string, tab: ReviewTab, limit = REVIEW_PAGE_SIZE): Promise<ReviewItem[]> {
      const lessonFields = { id: true, title: true, module: { select: { course: { select: { id: true, title: true } } } } } as const;
      const tasks = await db.taskSubmission.findMany({
        where: tab === "pending"
          ? pendingTaskWhere(organizationId)
          : { organizationId, status: tab === "approved" ? "APPROVED" : "REJECTED", membership: activeLearner },
        select: {
          id: true, text: true, feedback: true, createdAt: true, reviewedAt: true,
          membership: { select: memberNameFields },
          lesson: { select: lessonFields },
        },
        // Te beoordelen: oudste eerst (wie het langst wacht); nagekeken: laatst nagekeken eerst.
        orderBy: tab === "pending" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ reviewedAt: "desc" }, { id: "asc" }],
        take: tab === "pending" ? limit : REVIEW_HISTORY_LIMIT,
      });
      const items: ReviewItem[] = tasks.map((task) => ({
        kind: "task", id: task.id, learner: memberName(task.membership),
        courseId: task.lesson.module.course.id, courseTitle: task.lesson.module.course.title,
        lessonId: task.lesson.id, lessonTitle: task.lesson.title,
        createdAt: task.createdAt, text: task.text, feedback: task.feedback, reviewedAt: task.reviewedAt,
      }));
      if (tab !== "pending") return items;

      const attempts = await db.quizAttempt.findMany({
        where: pendingQuizWhere(organizationId),
        select: { id: true, createdAt: true, membership: { select: memberNameFields }, quiz: { select: { lesson: { select: lessonFields } } } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: limit,
      });
      return [...items, ...attempts.map((attempt): ReviewItem => ({
        kind: "quiz", id: attempt.id, learner: memberName(attempt.membership),
        courseId: attempt.quiz.lesson.module.course.id, courseTitle: attempt.quiz.lesson.module.course.title,
        lessonId: attempt.quiz.lesson.id, lessonTitle: attempt.quiz.lesson.title,
        createdAt: attempt.createdAt, text: null, feedback: null, reviewedAt: null,
      }))].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id)).slice(0, limit);
    },
  };
}

export type TeacherWorkStore = ReturnType<typeof createTeacherWorkStore>;
