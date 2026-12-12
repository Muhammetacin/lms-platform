import type { Prisma } from "../generated/prisma/client.ts";
import { emptyLearnerHistoryImpact, type LearnerHistoryImpact } from "./learner-history-core.ts";

type Transaction = Prisma.TransactionClient;

export type LearnerHistoryScope =
  | { kind: "lessons"; lessonIds: string[] }
  | { kind: "course"; courseId: string };

/** Telt de leerlinghistoriek die een definitieve verwijdering via cascade zou meenemen (issue #66). */
export async function learnerHistoryImpact(
  transaction: Transaction,
  organizationId: string,
  scope: LearnerHistoryScope,
): Promise<LearnerHistoryImpact> {
  const lessonIds = scope.kind === "lessons"
    ? scope.lessonIds
    : (await transaction.lesson.findMany({
        where: { organizationId, module: { courseId: scope.courseId } },
        select: { id: true },
      })).map(({ id }) => id);
  if (lessonIds.length === 0 && scope.kind === "lessons") return { ...emptyLearnerHistoryImpact };

  const lessonFilter = { organizationId, lessonId: { in: lessonIds } };
  const [completions, submissions, attempts, enrollments, awards] = await Promise.all([
    transaction.lessonCompletion.findMany({ where: lessonFilter, select: { membershipId: true } }),
    transaction.taskSubmission.findMany({ where: lessonFilter, select: { membershipId: true } }),
    transaction.quizAttempt.findMany({
      where: { organizationId, quiz: { lessonId: { in: lessonIds } } },
      select: { membershipId: true },
    }),
    scope.kind === "course"
      ? transaction.courseEnrollment.findMany({ where: { organizationId, courseId: scope.courseId }, select: { membershipId: true } })
      : Promise.resolve([]),
    scope.kind === "course"
      ? transaction.courseAward.findMany({ where: { organizationId, courseId: scope.courseId }, select: { membershipId: true } })
      : Promise.resolve([]),
  ]);
  const learners = new Set(
    [completions, submissions, attempts, enrollments, awards].flatMap((rows) => rows.map(({ membershipId }) => membershipId)),
  );
  return {
    learners: learners.size,
    lessonCompletions: completions.length,
    taskSubmissions: submissions.length,
    quizAttempts: attempts.length,
    enrollments: enrollments.length,
    awards: awards.length,
  };
}
