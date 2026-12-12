import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import {
  FEEDBACK_LIMITS,
  isClosedFeedbackStatus,
  type FeedbackAttachmentInfo,
  type FeedbackStore,
  type FeedbackTicketSummary,
  type FeedbackTicketView,
  type FeedbackTimelineEntry,
  type FeedbackViewer,
} from "./feedback-core.ts";

/** Timeline kinds a submitter or directeur may see. Internal notes, priority and epic changes stay with the platformbeheerder. */
const visibleKinds = ["COMMENT", "STATUS_CHANGE", "CATEGORY_CHANGE", "DUPLICATE"] as const;

const personSelect = { name: true, email: true, platformAdmin: true } as const;

const summarySelect = {
  id: true, number: true, category: true, status: true, title: true, authorUserId: true, createdAt: true, updatedAt: true,
  author: { select: personSelect },
} as const;

const detailSelect = {
  ...summarySelect,
  description: true, stepsToReproduce: true, expected: true, actual: true,
  courseId: true, lessonId: true, courseTitleSnapshot: true, lessonTitleSnapshot: true,
  pagePath: true, userAgent: true, viewport: true, appVersion: true, language: true, theme: true,
  closedAt: true,
  course: { select: { title: true } },
  lesson: { select: { title: true } },
  duplicateOf: { select: { number: true } },
  attachments: { select: { id: true, name: true, mediaType: true, size: true, createdAt: true }, orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] },
  comments: {
    where: { kind: { in: [...visibleKinds] } },
    select: { id: true, kind: true, body: true, fromValue: true, toValue: true, createdAt: true, author: { select: personSelect } },
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  },
} satisfies Prisma.FeedbackTicketSelect;

type SummaryRow = Prisma.FeedbackTicketGetPayload<{ select: typeof summarySelect }>;
type DetailRow = Prisma.FeedbackTicketGetPayload<{ select: typeof detailSelect }>;

function personName(person: { name: string | null; email: string } | null) {
  return person ? person.name || person.email : null;
}

function toSummary(row: SummaryRow, viewer: FeedbackViewer): FeedbackTicketSummary {
  return {
    id: row.id, number: row.number, category: row.category, status: row.status, title: row.title,
    authorName: personName(row.author), isOwn: row.authorUserId === viewer.userId,
    createdAt: row.createdAt, updatedAt: row.updatedAt,
  };
}

function toView(row: DetailRow, viewer: FeedbackViewer): FeedbackTicketView {
  return {
    ...toSummary(row, viewer),
    description: row.description,
    stepsToReproduce: row.stepsToReproduce,
    expected: row.expected,
    actual: row.actual,
    courseId: row.courseId,
    lessonId: row.lessonId,
    courseTitle: row.course?.title ?? row.courseTitleSnapshot,
    lessonTitle: row.lesson?.title ?? row.lessonTitleSnapshot,
    context: { pagePath: row.pagePath, userAgent: row.userAgent, viewport: row.viewport, appVersion: row.appVersion, language: row.language, theme: row.theme },
    duplicateOfNumber: row.duplicateOf?.number ?? null,
    closedAt: row.closedAt,
    attachments: row.attachments,
    timeline: row.comments.map((comment) => toEntry(comment)),
  };
}

function toEntry(comment: DetailRow["comments"][number]): FeedbackTimelineEntry {
  return {
    id: comment.id,
    kind: comment.kind as FeedbackTimelineEntry["kind"],
    body: comment.body,
    fromValue: comment.fromValue,
    toValue: comment.toValue,
    authorName: personName(comment.author),
    authorIsPlatformAdmin: comment.author?.platformAdmin === true,
    createdAt: comment.createdAt,
  };
}

/** Tickets of this school the viewer may open: own ones, or all with school rights. */
function visibleWhere(viewer: FeedbackViewer, ticketId?: string): Prisma.FeedbackTicketWhereInput {
  return {
    ...(ticketId ? { id: ticketId } : {}),
    organizationId: viewer.organizationId,
    ...(viewer.canViewSchool ? {} : { authorUserId: viewer.userId }),
  };
}

const ownWhere = (viewer: FeedbackViewer, ticketId: string): Prisma.FeedbackTicketWhereInput =>
  ({ id: ticketId, organizationId: viewer.organizationId, authorUserId: viewer.userId });

export function createPrismaFeedbackStore(db: PrismaClient): FeedbackStore {
  /** Exists in this school and visible → "own" / "other"; otherwise null (reported as not found). */
  async function access(viewer: FeedbackViewer, ticketId: string) {
    const ticket = await db.feedbackTicket.findFirst({ where: visibleWhere(viewer, ticketId), select: { authorUserId: true, status: true } });
    if (!ticket) return null;
    return { own: ticket.authorUserId === viewer.userId, closed: isClosedFeedbackStatus(ticket.status) };
  }

  return {
    async lessonOptions(viewer) {
      const courses = await db.course.findMany({
        where: { organizationId: viewer.organizationId },
        select: {
          id: true, title: true,
          modules: { select: { lessons: { select: { id: true, title: true }, orderBy: { position: "asc" } } }, orderBy: { position: "asc" } },
        },
        orderBy: [{ title: "asc" }, { id: "asc" }],
        take: 200,
      });
      return courses.map((course) => ({
        courseId: course.id,
        courseTitle: course.title,
        lessons: course.modules.flatMap((courseModule) => courseModule.lessons),
      })).filter((course) => course.lessons.length > 0);
    },

    async create(viewer, input) {
      return db.$transaction(async (transaction) => {
        let courseId = input.courseId;
        let courseTitle: string | null = null;
        let lessonTitle: string | null = null;
        if (input.lessonId) {
          const lesson = await transaction.lesson.findFirst({
            where: { id: input.lessonId, organizationId: viewer.organizationId },
            select: { title: true, module: { select: { courseId: true, course: { select: { title: true } } } } },
          });
          if (!lesson) return { kind: "invalid_lesson" as const };
          if (courseId && courseId !== lesson.module.courseId) return { kind: "invalid_lesson" as const };
          courseId = lesson.module.courseId;
          courseTitle = lesson.module.course.title;
          lessonTitle = lesson.title;
        } else if (courseId) {
          const course = await transaction.course.findFirst({ where: { id: courseId, organizationId: viewer.organizationId }, select: { title: true } });
          if (!course) return { kind: "invalid_course" as const };
          courseTitle = course.title;
        }
        const membership = await transaction.organizationMembership.findUnique({
          where: { userId_organizationId: { userId: viewer.userId, organizationId: viewer.organizationId } },
          select: { role: true, active: true },
        });
        const created = await transaction.feedbackTicket.create({
          data: {
            organizationId: viewer.organizationId,
            authorUserId: viewer.userId,
            // Null for the platformbeheerder, who has no membership in the school.
            authorRole: membership?.active ? membership.role : null,
            category: input.category,
            title: input.title,
            description: input.description,
            stepsToReproduce: input.stepsToReproduce,
            expected: input.expected,
            actual: input.actual,
            courseId,
            lessonId: input.lessonId,
            courseTitleSnapshot: courseTitle,
            lessonTitleSnapshot: lessonTitle,
            ...input.context,
          },
          select: detailSelect,
        });
        return { kind: "created" as const, ticket: toView(created, viewer) };
      });
    },

    async list(viewer, scope) {
      const rows = await db.feedbackTicket.findMany({
        where: scope === "school" && viewer.canViewSchool
          ? { organizationId: viewer.organizationId }
          : { organizationId: viewer.organizationId, authorUserId: viewer.userId },
        select: summarySelect,
        orderBy: [{ updatedAt: "desc" }, { number: "desc" }],
        take: 200,
      });
      return rows.map((row) => toSummary(row, viewer));
    },

    async get(viewer, ticketId) {
      const row = await db.feedbackTicket.findFirst({ where: visibleWhere(viewer, ticketId), select: detailSelect });
      return row ? toView(row, viewer) : null;
    },

    async addComment(viewer, ticketId, body) {
      const found = await access(viewer, ticketId);
      if (!found) return { kind: "not_found" };
      // The directeur reads other tickets of the school but does not react on them.
      if (!found.own) return { kind: "forbidden" };
      const [comment] = await db.$transaction([
        db.feedbackComment.create({
          data: { ticketId, authorUserId: viewer.userId, kind: "COMMENT", body },
          select: detailSelect.comments.select,
        }),
        db.feedbackTicket.update({ where: { id: ticketId }, data: { updatedAt: new Date() }, select: { id: true } }),
      ]);
      return { kind: "added", entry: toEntry(comment) };
    },

    async addAttachment(viewer, ticketId, file) {
      return db.$transaction(async (transaction) => {
        // Lock the ticket row so two parallel uploads cannot pass the limit together.
        const locked = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "FeedbackTicket" WHERE "id" = ${ticketId}::uuid AND "organizationId" = ${viewer.organizationId}::uuid FOR UPDATE`;
        if (locked.length === 0) return { kind: "not_found" as const };
        const ticket = await transaction.feedbackTicket.findFirst({ where: visibleWhere(viewer, ticketId), select: { authorUserId: true, status: true } });
        if (!ticket) return { kind: "not_found" as const };
        if (ticket.authorUserId !== viewer.userId) return { kind: "forbidden" as const };
        if (isClosedFeedbackStatus(ticket.status)) return { kind: "closed" as const };
        const count = await transaction.feedbackAttachment.count({ where: { ticketId } });
        if (count >= FEEDBACK_LIMITS.attachmentsPerTicket) return { kind: "too_many" as const };
        const attachment: FeedbackAttachmentInfo = await transaction.feedbackAttachment.create({
          data: { ticketId, name: file.name, mediaType: file.mediaType, size: file.bytes.byteLength, bytes: new Uint8Array(file.bytes), uploadedByUserId: viewer.userId },
          select: { id: true, name: true, mediaType: true, size: true, createdAt: true },
        });
        return { kind: "added" as const, attachment };
      });
    },

    async readAttachment(viewer, ticketId, attachmentId) {
      const file = await db.feedbackAttachment.findFirst({
        where: { id: attachmentId, ticketId, ticket: visibleWhere(viewer) },
        select: { name: true, mediaType: true, bytes: true },
      });
      return file ? { name: file.name, mediaType: file.mediaType, bytes: new Uint8Array(file.bytes) } : null;
    },

    async deleteAttachment(viewer, ticketId, attachmentId) {
      const found = await access(viewer, ticketId);
      if (!found) return "not_found";
      if (!found.own) return "forbidden";
      if (found.closed) return "closed";
      const { count } = await db.feedbackAttachment.deleteMany({ where: { id: attachmentId, ticketId, ticket: ownWhere(viewer, ticketId) } });
      return count === 1 ? "deleted" : "not_found";
    },
  };
}
