import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";

/**
 * LMS-159 (#169): right of access and data portability (art. 15 and 20 AVG). Everything Kademe stores
 * about one membership, as plain JSON. Password hashes, session tokens and invitation tokens are left out:
 * they are security data, not information about the person. The profile photo is included as base64.
 */
export const PERSONAL_DATA_EXPORT_VERSION = 1;

export type PersonalDataExport = Awaited<ReturnType<typeof collectPersonalData>>;

type Db = PrismaClient | Prisma.TransactionClient;

export async function collectPersonalData(db: Db, organizationId: string, membershipId: string, now = new Date()) {
  const membership = await db.organizationMembership.findFirst({
    where: { id: membershipId, organizationId },
    select: {
      id: true, role: true, active: true, employeeName: true, jobTitle: true, department: true, phone: true,
      employeeNumber: true, createdAt: true, userId: true, rewardsShared: true,
      user: { select: { email: true, name: true, createdAt: true, privacyAcceptedVersion: true, privacyAcceptedAt: true } },
      organization: { select: { name: true } },
      profilePhoto: { select: { mediaType: true, bytes: true } },
    },
  });
  if (!membership) return null;
  const scope = { organizationId, membershipId };
  const [teams, enrollments, completions, quizAttempts, submissions, courseAwards, classBadges, feedback, attendance] = await Promise.all([
    db.teamMembership.findMany({ where: scope, select: { createdAt: true, team: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    db.courseEnrollment.findMany({ where: scope, select: { createdAt: true, course: { select: { title: true } } }, orderBy: { createdAt: "asc" } }),
    db.lessonCompletion.findMany({ where: scope, select: { completedAt: true, lesson: { select: { title: true } } }, orderBy: { completedAt: "asc" } }),
    db.quizAttempt.findMany({
      where: scope,
      select: { createdAt: true, score: true, totalQuestions: true, pendingReview: true, selections: true, answers: true, questions: true, quiz: { select: { lesson: { select: { title: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    db.taskSubmission.findMany({
      where: scope,
      select: { createdAt: true, text: true, status: true, feedback: true, reviewedAt: true, lesson: { select: { title: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.courseAward.findMany({ where: scope, select: { kind: true, courseTitle: true, recipientName: true, issuedAt: true }, orderBy: { issuedAt: "asc" } }),
    db.classBadgeAward.findMany({
      where: scope,
      select: { note: true, awardedAt: true, expiresAt: true, revokedAt: true, badge: { select: { titleNl: true, titleTr: true, grade: true } } },
      orderBy: { awardedAt: "asc" },
    }),
    db.feedbackTicket.findMany({
      where: { organizationId, authorUserId: membership.userId },
      select: { createdAt: true, title: true, description: true, status: true },
      orderBy: { createdAt: "asc" },
    }),
    // LMS-163 (#194): eigen aanwezigheid in het klasboek.
    db.classAttendance.findMany({
      where: scope,
      select: { status: true, note: true, session: { select: { date: true, topic: true, team: { select: { name: true } } } } },
      orderBy: { session: { date: "asc" } },
    }),
  ]);

  return {
    format: "kademe-personal-data",
    version: PERSONAL_DATA_EXPORT_VERSION,
    exportedAt: now.toISOString(),
    school: membership.organization.name,
    person: {
      email: membership.user.email,
      name: membership.employeeName ?? membership.user.name,
      role: membership.role,
      active: membership.active,
      jobTitle: membership.jobTitle,
      department: membership.department,
      phone: membership.phone,
      studentNumber: membership.employeeNumber,
      accountCreatedAt: membership.user.createdAt.toISOString(),
      privacyStatementConfirmed: membership.user.privacyAcceptedAt
        ? { version: membership.user.privacyAcceptedVersion, at: membership.user.privacyAcceptedAt.toISOString() }
        : null,
      rewardsSharedWithClass: membership.rewardsShared,
      joinedSchoolAt: membership.createdAt.toISOString(),
      profilePhoto: membership.profilePhoto
        ? { mediaType: membership.profilePhoto.mediaType, base64: Buffer.from(membership.profilePhoto.bytes).toString("base64") }
        : null,
    },
    classes: teams.map(({ team, createdAt }) => ({ name: team.name, since: createdAt.toISOString() })),
    courses: enrollments.map(({ course, createdAt }) => ({ title: course.title, enrolledAt: createdAt.toISOString() })),
    completedLessons: completions.map(({ lesson, completedAt }) => ({ title: lesson.title, completedAt: completedAt.toISOString() })),
    quizAttempts: quizAttempts.map(({ quiz, createdAt, score, totalQuestions, pendingReview, selections, answers, questions }) => ({
      lesson: quiz.lesson.title, submittedAt: createdAt.toISOString(), score, totalQuestions, pendingReview, selections, answers, questions,
    })),
    tasks: submissions.map(({ lesson, createdAt, text, status, feedback: teacherFeedback, reviewedAt }) => ({
      lesson: lesson.title, submittedAt: createdAt.toISOString(), text, status, teacherFeedback, reviewedAt: reviewedAt?.toISOString() ?? null,
    })),
    certificatesAndBadges: courseAwards.map((award) => ({ ...award, issuedAt: award.issuedAt.toISOString() })),
    classBadges: classBadges.map(({ badge, note, awardedAt, expiresAt, revokedAt }) => ({
      title: badge.titleNl, titleTr: badge.titleTr, grade: badge.grade, note,
      awardedAt: awardedAt.toISOString(), expiresAt: expiresAt?.toISOString() ?? null, revokedAt: revokedAt?.toISOString() ?? null,
    })),
    attendance: attendance.map(({ status, note, session }) => ({
      date: session.date.toISOString().slice(0, 10), class: session.team.name, lesson: session.topic, status, note,
    })),
    reports: feedback.map(({ createdAt, title, description, status }) => ({ createdAt: createdAt.toISOString(), title, description, status })),
  };
}

export function personalDataResponse(data: NonNullable<PersonalDataExport>) {
  const day = data.exportedAt.slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="kademe-gegevens-${day}.json"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
