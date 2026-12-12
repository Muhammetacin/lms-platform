import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import type { FeedbackStatus } from "../generated/prisma/enums.ts";
import { closedFeedbackStatuses, feedbackStatuses, isClosedFeedbackStatus } from "./feedback-core.ts";
import {
  FEEDBACK_DUPLICATE_DEPTH,
  FEEDBACK_PAGE_SIZE,
  feedbackNumberQuery,
  type FeedbackChange,
  type FeedbackChangeResult,
  type FeedbackEpic,
  type FeedbackQueueFilters,
  type FeedbackTriageEntry,
  type FeedbackTriageStore,
  type FeedbackTriageTicket,
} from "./feedback-triage-core.ts";

const personSelect = { name: true, email: true, platformAdmin: true } as const;

const queueSelect = {
  id: true, number: true, title: true, category: true, status: true, priority: true, organizationId: true, epicId: true,
  createdAt: true, updatedAt: true,
  organization: { select: { name: true } },
  epic: { select: { title: true } },
  author: { select: personSelect },
  duplicateOf: { select: { number: true } },
  _count: { select: { attachments: true } },
} satisfies Prisma.FeedbackTicketSelect;

const detailSelect = {
  ...queueSelect,
  description: true, stepsToReproduce: true, expected: true, actual: true, authorRole: true,
  courseId: true, lessonId: true, courseTitleSnapshot: true, lessonTitleSnapshot: true,
  pagePath: true, userAgent: true, viewport: true, appVersion: true, language: true, theme: true,
  duplicateOfId: true, closedAt: true,
  course: { select: { title: true } },
  lesson: { select: { title: true } },
  duplicates: { select: { id: true, number: true, title: true }, orderBy: { number: "asc" as const } },
  attachments: { select: { id: true, name: true, mediaType: true, size: true, createdAt: true }, orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] },
  comments: {
    select: { id: true, kind: true, body: true, fromValue: true, toValue: true, createdAt: true, author: { select: personSelect } },
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  },
} satisfies Prisma.FeedbackTicketSelect;

type QueueRow = Prisma.FeedbackTicketGetPayload<{ select: typeof queueSelect }>;
type DetailRow = Prisma.FeedbackTicketGetPayload<{ select: typeof detailSelect }>;
type CommentRow = DetailRow["comments"][number];

const personName = (person: { name: string | null; email: string } | null) => (person ? person.name || person.email : null);

function toQueueItem(row: QueueRow) {
  return {
    id: row.id, number: row.number, title: row.title, category: row.category, status: row.status, priority: row.priority,
    organizationId: row.organizationId, organizationName: row.organization.name,
    epicId: row.epicId, epicTitle: row.epic?.title ?? null,
    authorName: personName(row.author), attachmentCount: row._count.attachments,
    duplicateOfNumber: row.duplicateOf?.number ?? null,
    createdAt: row.createdAt, updatedAt: row.updatedAt,
  };
}

function toEntry(comment: CommentRow): FeedbackTriageEntry {
  return {
    id: comment.id, kind: comment.kind, body: comment.body, fromValue: comment.fromValue, toValue: comment.toValue,
    authorName: personName(comment.author), authorIsPlatformAdmin: comment.author?.platformAdmin === true, createdAt: comment.createdAt,
  };
}

function toTicket(row: DetailRow): FeedbackTriageTicket {
  const item: Omit<ReturnType<typeof toQueueItem>, "attachmentCount"> & { attachmentCount?: number } = toQueueItem(row);
  delete item.attachmentCount;
  return {
    ...item,
    description: row.description, stepsToReproduce: row.stepsToReproduce, expected: row.expected, actual: row.actual,
    authorEmail: row.author?.email ?? null, authorRole: row.authorRole,
    courseId: row.courseId, lessonId: row.lessonId,
    courseTitle: row.course?.title ?? row.courseTitleSnapshot, lessonTitle: row.lesson?.title ?? row.lessonTitleSnapshot,
    context: { pagePath: row.pagePath, userAgent: row.userAgent, viewport: row.viewport, appVersion: row.appVersion, language: row.language, theme: row.theme },
    duplicateOfId: row.duplicateOfId, duplicates: row.duplicates, closedAt: row.closedAt,
    attachments: row.attachments, timeline: row.comments.map(toEntry),
  };
}

function queueWhere(filters: FeedbackQueueFilters): Prisma.FeedbackTicketWhereInput {
  const where: Prisma.FeedbackTicketWhereInput = {};
  if (filters.status === "open") where.status = { notIn: [...closedFeedbackStatuses] };
  else if (filters.status === "closed") where.status = { in: [...closedFeedbackStatuses] };
  else if (filters.status) where.status = filters.status;
  if (filters.category) where.category = filters.category;
  if (filters.priority === "none") where.priority = null;
  else if (filters.priority) where.priority = filters.priority;
  if (filters.organizationId) where.organizationId = filters.organizationId;
  if (filters.epicId === "none") where.epicId = null;
  else if (filters.epicId) where.epicId = filters.epicId;
  if (filters.q) {
    const number = feedbackNumberQuery(filters.q);
    where.OR = [
      { title: { contains: filters.q, mode: "insensitive" } },
      ...(number !== null ? [{ number }] : []),
    ];
  }
  return where;
}

function queueOrder(sort: FeedbackQueueFilters["sort"]): Prisma.FeedbackTicketOrderByWithRelationInput[] {
  if (sort === "oldest") return [{ createdAt: "asc" }, { number: "asc" }];
  if (sort === "updated") return [{ updatedAt: "desc" }, { number: "desc" }];
  if (sort === "priority") return [{ priority: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }, { number: "asc" }];
  return [{ createdAt: "desc" }, { number: "desc" }];
}

type Tx = Prisma.TransactionClient;
type Line = Prisma.FeedbackCommentCreateManyInput;

/** Follows a duplicate chain to its original; null if it loops back to `self` or is too deep. */
async function resolveOriginal(tx: Tx, startId: string, self: string) {
  let currentId = startId;
  for (let step = 0; step < FEEDBACK_DUPLICATE_DEPTH; step += 1) {
    if (currentId === self) return null;
    const current = await tx.feedbackTicket.findUnique({ where: { id: currentId }, select: { id: true, number: true, status: true, duplicateOfId: true } });
    if (!current) return null;
    if (current.status !== "DUPLICATE" || !current.duplicateOfId) return current;
    currentId = current.duplicateOfId;
  }
  return null;
}

async function applyChange(tx: Tx, actorUserId: string, ticketId: string, change: FeedbackChange): Promise<Exclude<FeedbackChangeResult["kind"], "updated"> | "updated"> {
  const ticket = await tx.feedbackTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, status: true, priority: true, category: true, epicId: true, lessonId: true, duplicateOfId: true, closedAt: true, epic: { select: { title: true } } },
  });
  if (!ticket) return "not_found";
  const data: Prisma.FeedbackTicketUncheckedUpdateInput = {};
  const lines: Line[] = [];
  const last = await tx.feedbackComment.findFirst({ where: { ticketId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  // Lines get strictly increasing times so the timeline keeps their order, also for quick successive changes.
  const now = Math.max(Date.now(), (last?.createdAt.getTime() ?? 0) + 1);
  const line = (kind: Line["kind"], fromValue: string | null, toValue: string | null) =>
    lines.push({ ticketId, authorUserId: actorUserId, kind, fromValue, toValue, createdAt: new Date(now + lines.length) });

  if (change.category !== undefined && change.category !== ticket.category) {
    if (change.category === "LESSON_CONTENT" && !ticket.lessonId) return "needs_lesson";
    data.category = change.category;
    line("CATEGORY_CHANGE", ticket.category, change.category);
  }
  if (change.priority !== undefined && change.priority !== ticket.priority) {
    data.priority = change.priority;
    line("PRIORITY_CHANGE", ticket.priority, change.priority);
  }
  if (change.epicId !== undefined && change.epicId !== ticket.epicId) {
    const epic = change.epicId ? await tx.feedbackEpic.findUnique({ where: { id: change.epicId }, select: { title: true } }) : null;
    if (change.epicId && !epic) return "invalid_epic";
    data.epicId = change.epicId;
    line("EPIC_CHANGE", ticket.epic?.title ?? null, epic?.title ?? null);
  }
  if (change.status === "DUPLICATE") {
    const original = await resolveOriginal(tx, change.duplicateOfId!, ticketId);
    if (!original) return "invalid_duplicate";
    if (ticket.status !== "DUPLICATE" || ticket.duplicateOfId !== original.id) {
      data.duplicateOfId = original.id;
      line("DUPLICATE", null, String(original.number));
      // Keep chains flat: duplicates of this ticket now point at the original.
      await tx.feedbackTicket.updateMany({ where: { duplicateOfId: ticketId }, data: { duplicateOfId: original.id } });
    }
  } else if (change.status !== undefined && ticket.status === "DUPLICATE") {
    data.duplicateOfId = null;
  }
  if (change.status !== undefined && change.status !== ticket.status) {
    data.status = change.status;
    line("STATUS_CHANGE", ticket.status, change.status);
    const wasClosed = isClosedFeedbackStatus(ticket.status);
    const isClosed = isClosedFeedbackStatus(change.status);
    if (isClosed && !wasClosed) data.closedAt = new Date();
    if (!isClosed) data.closedAt = null;
  }
  if (Object.keys(data).length === 0) return "updated";
  await tx.feedbackTicket.update({ where: { id: ticketId }, data, select: { id: true } });
  if (lines.length) await tx.feedbackComment.createMany({ data: lines });
  return "updated";
}

async function epicView(db: PrismaClient | Tx, where: Prisma.FeedbackEpicWhereInput): Promise<FeedbackEpic[]> {
  const epics = await db.feedbackEpic.findMany({
    where,
    select: { id: true, title: true, description: true, status: true, createdAt: true, _count: { select: { tickets: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  if (epics.length === 0) return [];
  const closed = await db.feedbackTicket.groupBy({
    by: ["epicId"],
    where: { epicId: { in: epics.map((epic) => epic.id) }, status: { in: [...closedFeedbackStatuses] } },
    _count: { _all: true },
  });
  const closedBy = new Map(closed.map((row) => [row.epicId, row._count._all]));
  return epics.map(({ _count, ...epic }) => ({ ...epic, ticketCount: _count.tickets, closedCount: closedBy.get(epic.id) ?? 0 }));
}

export function createPrismaFeedbackTriageStore(db: PrismaClient): FeedbackTriageStore {
  const get = async (ticketId: string) => {
    const row = await db.feedbackTicket.findUnique({ where: { id: ticketId }, select: detailSelect });
    return row ? toTicket(row) : null;
  };

  return {
    async queue(filters) {
      const where = queueWhere(filters);
      const [rows, total, statusCounts, urgentOpenBugs] = await Promise.all([
        db.feedbackTicket.findMany({ where, select: queueSelect, orderBy: queueOrder(filters.sort), skip: (filters.page - 1) * FEEDBACK_PAGE_SIZE, take: FEEDBACK_PAGE_SIZE }),
        db.feedbackTicket.count({ where }),
        db.feedbackTicket.groupBy({ by: ["status"], _count: { _all: true } }),
        db.feedbackTicket.count({ where: { category: "BUG", priority: { in: ["HIGH", "URGENT"] }, status: { notIn: [...closedFeedbackStatuses] } } }),
      ]);
      const counts = Object.fromEntries(feedbackStatuses.map((status) => [status, 0])) as Record<FeedbackStatus, number>;
      for (const row of statusCounts) counts[row.status] = row._count._all;
      return { tickets: rows.map(toQueueItem), total, page: filters.page, pageSize: FEEDBACK_PAGE_SIZE, counts, urgentOpenBugs };
    },

    get,

    async change(actorUserId, ticketId, change) {
      const kind = await db.$transaction((tx) => applyChange(tx, actorUserId, ticketId, change));
      if (kind !== "updated") return { kind };
      const ticket = await get(ticketId);
      return ticket ? { kind: "updated", ticket } : { kind: "not_found" };
    },

    async bulk(actorUserId, ticketIds, change) {
      return db.$transaction(async (tx) => {
        const found = await tx.feedbackTicket.findMany({ where: { id: { in: ticketIds } }, select: { id: true } });
        if (found.length !== ticketIds.length) {
          const known = new Set(found.map((row) => row.id));
          return { kind: "not_found" as const, missing: ticketIds.filter((id) => !known.has(id)) };
        }
        if (change.epicId && !await tx.feedbackEpic.findUnique({ where: { id: change.epicId }, select: { id: true } })) {
          return { kind: "invalid_epic" as const };
        }
        for (const ticketId of ticketIds) {
          const result = await applyChange(tx, actorUserId, ticketId, change);
          if (result !== "updated") throw new Error(`Bulk change failed: ${result}`);
        }
        return { kind: "updated" as const, updated: ticketIds.length };
      }, { timeout: 30_000 });
    },

    async comment(actorUserId, ticketId, body, internal) {
      const exists = await db.feedbackTicket.findUnique({ where: { id: ticketId }, select: { id: true } });
      if (!exists) return null;
      const [comment] = await db.$transaction([
        db.feedbackComment.create({ data: { ticketId, authorUserId: actorUserId, kind: internal ? "INTERNAL_NOTE" : "COMMENT", body }, select: detailSelect.comments.select }),
        // An internal note does not count as news for the submitter.
        ...(internal ? [] : [db.feedbackTicket.update({ where: { id: ticketId }, data: { updatedAt: new Date() }, select: { id: true } })]),
      ]);
      return toEntry(comment);
    },

    async deleteTicket(ticketId) {
      return (await db.feedbackTicket.deleteMany({ where: { id: ticketId } })).count === 1;
    },

    async readAttachment(ticketId, attachmentId) {
      const file = await db.feedbackAttachment.findFirst({ where: { id: attachmentId, ticketId }, select: { name: true, mediaType: true, bytes: true } });
      return file ? { name: file.name, mediaType: file.mediaType, bytes: new Uint8Array(file.bytes) } : null;
    },

    async deleteAttachment(ticketId, attachmentId) {
      return (await db.feedbackAttachment.deleteMany({ where: { id: attachmentId, ticketId } })).count === 1;
    },

    epics: () => epicView(db, {}),

    schools: () => db.organization.findMany({
      where: { feedbackTickets: { some: {} } },
      select: { id: true, name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),

    async createEpic(input) {
      const epic = await db.feedbackEpic.create({ data: input, select: { id: true } });
      return (await epicView(db, { id: epic.id }))[0]!;
    },

    async updateEpic(epicId, input) {
      const { count } = await db.feedbackEpic.updateMany({ where: { id: epicId }, data: input });
      return count === 1 ? (await epicView(db, { id: epicId }))[0]! : null;
    },

    async purgeAttachments(cutoff) {
      const { count } = await db.feedbackAttachment.deleteMany({ where: { ticket: { closedAt: { lt: cutoff } } } });
      return count;
    },
  };
}
