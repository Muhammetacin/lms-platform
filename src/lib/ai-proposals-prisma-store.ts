import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import type { AiProposalRecord, AiProposalStore } from "./ai-proposals-core.ts";

const proposalSelect = {
  id: true,
  userId: true,
  kind: true,
  status: true,
  request: true,
  output: true,
  createdAt: true,
} as const;

type Row = Prisma.AiGenerationGetPayload<{ select: typeof proposalSelect }>;

function targetLessonId(request: unknown) {
  if (typeof request !== "object" || request === null || Array.isArray(request)) return null;
  const value = (request as Record<string, unknown>).quizLessonId ?? (request as Record<string, unknown>).taskLessonId;
  return typeof value === "string" ? value : null;
}

/** Adds author names and the target lesson; both are read within the same school only. */
async function enrich(db: PrismaClient, organizationId: string, rows: Row[]): Promise<AiProposalRecord[]> {
  const userIds = [...new Set(rows.map((row) => row.userId))];
  const lessonIds = [...new Set(rows.map((row) => targetLessonId(row.request)).filter((id): id is string => id !== null))];
  const [members, lessons] = await Promise.all([
    userIds.length
      ? db.organizationMembership.findMany({
        where: { organizationId, userId: { in: userIds } },
        select: { userId: true, employeeName: true, user: { select: { name: true, email: true } } },
      })
      : [],
    lessonIds.length
      ? db.lesson.findMany({
        where: { organizationId, id: { in: lessonIds } },
        select: { id: true, title: true, module: { select: { course: { select: { id: true, title: true } } } } },
      })
      : [],
  ]);
  const names = new Map(members.map((member) => [member.userId, member.employeeName?.trim() || member.user.name?.trim() || member.user.email]));
  const targets = new Map(lessons.map((lesson) => [lesson.id, {
    courseId: lesson.module.course.id,
    courseTitle: lesson.module.course.title,
    lessonId: lesson.id,
    lessonTitle: lesson.title,
  }]));
  return rows.map((row) => {
    const lessonId = targetLessonId(row.request);
    return {
      ...row,
      // A former colleague who left the school keeps their proposals without a name.
      authorName: names.get(row.userId) ?? "",
      target: lessonId ? targets.get(lessonId) ?? null : null,
    };
  });
}

export function createPrismaAiProposalStore(db: PrismaClient): AiProposalStore {
  return {
    async list(organizationId, { authorId, since, limit }) {
      const rows = await db.aiGeneration.findMany({
        where: {
          organizationId,
          ...(authorId ? { userId: authorId } : {}),
          OR: [{ createdAt: { gte: since } }, { status: "APPLIED" }],
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: limit,
        select: proposalSelect,
      });
      return enrich(db, organizationId, rows);
    },

    async get(organizationId, id) {
      const row = await db.aiGeneration.findFirst({ where: { id, organizationId }, select: proposalSelect });
      return row ? (await enrich(db, organizationId, [row]))[0] : null;
    },

    async discard(organizationId, id) {
      const result = await db.aiGeneration.updateMany({
        where: { id, organizationId, status: "DRAFT" },
        data: { status: "DISCARDED", output: Prisma.DbNull },
      });
      return result.count === 1;
    },
  };
}
