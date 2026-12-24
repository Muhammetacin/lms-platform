/**
 * LMS-139: builds a demo school as plain rows, ready to insert. Pure and deterministic apart from the ids
 * (course ids are fixed, see demoCourseId) and the dates, which are placed on the weekends before `now` so the demo always looks recent.
 * Progress follows the same rules as the app: quiz answers are graded with gradeQuizAnswers, open answers
 * and tasks are checked by a teacher, and a badge or certificate is only issued once every lesson is done.
 */
import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "../generated/prisma/client.ts";
import { yildizSchool, type DemoLesson, type DemoQuiz, type DemoSchool } from "./demo-seed-content.ts";
import { demoSchools } from "./demo-seed-schools.ts";
import { classBadgeExpiry } from "./class-badge-core.ts";
import { gradeQuizAnswers, quizQuestionRow, quizQuestionSnapshot, quizScore, validQuizSettings, type AuthorQuizQuestion, type GradedQuizAnswer, type QuizAnswer } from "./quiz-core.ts";

export class DemoSeedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DemoSeedError";
  }
}

export const DEMO_SEED_WEEKS = 10;
const MIN_PASSWORD_LENGTH = 12;

export type DemoSeedConfig = { school: DemoSchool; password: string };

/**
 * The seed deletes and rebuilds one school, so it only runs when DEMO_SEED_CONFIRM names that school by its slug.
 * A deployment marked as production (APP_ENV, DEPLOYMENT_ENV, ENVIRONMENT, VERCEL_ENV or RAILWAY_ENVIRONMENT_NAME) is always refused.
 * NODE_ENV is not checked on purpose: a staging server runs with NODE_ENV=production.
 */
export function readDemoSeedConfig(environment: Readonly<Record<string, string | undefined>>): DemoSeedConfig {
  const markers = [environment.APP_ENV, environment.DEPLOYMENT_ENV, environment.ENVIRONMENT, environment.VERCEL_ENV, environment.RAILWAY_ENVIRONMENT_NAME];
  if (markers.some((value) => /^(prod|production)$/i.test(value?.trim() ?? ""))) {
    throw new DemoSeedError("The demo seed never runs in a production environment.");
  }
  const school = demoSchools.find(({ slug }) => slug === environment.DEMO_SEED_CONFIRM);
  if (!school) {
    throw new DemoSeedError(`Set DEMO_SEED_CONFIRM to the demo school to rebuild (its existing data is replaced): ${demoSchools.map(({ slug }) => slug).join(", ")}.`);
  }
  const password = environment.DEMO_SEED_PASSWORD ?? "";
  if ([...password].length < MIN_PASSWORD_LENGTH || /\s/.test(password)) {
    throw new DemoSeedError(`Set DEMO_SEED_PASSWORD to at least ${MIN_PASSWORD_LENGTH} characters without spaces; every demo account uses it.`);
  }
  return { school, password };
}

/** Small seeded generator (mulberry32) so every run gives the same demo. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 24 * 60 * 60 * 1000;

export type DemoDay = { start: Date; weekend: boolean };

/**
 * Lesson days of the last `weeks` weeks before `now`, oldest first (UTC): the weekend school on Saturday and Sunday morning,
 * and homework on weekday evenings.
 */
export function demoDays(now: Date, weeks = DEMO_SEED_WEEKS): DemoDay[] {
  const days: DemoDay[] = [];
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let offset = weeks * 7; offset >= 0; offset -= 1) {
    const day = today - offset * DAY;
    const weekday = new Date(day).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const start = new Date(day + (weekend ? 9 : 17) * 60 * 60 * 1000);
    if (start.getTime() < now.getTime()) days.push({ start, weekend });
  }
  return days;
}

/**
 * v1.4.7: vaste cursus-id per demo-cursus (UUID-vorm, versie 5 uit de schoolslug en de volgorde). Zo houdt een demo-cursus
 * na elke seed hetzelfde cursusbeeld (kleur + motief hangen aan de id) en blijven de schermafbeeldingstests stabiel.
 */
export function demoCourseId(courseIndex: number, schoolSlug = yildizSchool.slug) {
  const bytes = createHash("sha1").update(`kademe-demo-course:${schoolSlug}:${courseIndex}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type DemoUser = { id: string; email: string; name: string };

export type DemoPlan = {
  organization: Prisma.OrganizationCreateManyInput;
  users: DemoUser[];
  memberships: Prisma.OrganizationMembershipCreateManyInput[];
  teams: Prisma.TeamCreateManyInput[];
  teamMemberships: Prisma.TeamMembershipCreateManyInput[];
  courses: Prisma.CourseCreateManyInput[];
  modules: Prisma.CourseModuleCreateManyInput[];
  lessons: Prisma.LessonCreateManyInput[];
  quizzes: Prisma.QuizCreateManyInput[];
  questions: Prisma.QuizQuestionCreateManyInput[];
  teamAssignments: Prisma.CourseTeamAssignmentCreateManyInput[];
  enrollments: Prisma.CourseEnrollmentCreateManyInput[];
  completions: Prisma.LessonCompletionCreateManyInput[];
  attempts: Prisma.QuizAttemptCreateManyInput[];
  submissions: Prisma.TaskSubmissionCreateManyInput[];
  awards: Prisma.CourseAwardCreateManyInput[];
  classBadges: Prisma.ClassBadgeCreateManyInput[];
  classBadgeAwards: Prisma.ClassBadgeAwardCreateManyInput[];
  /** LMS-166: Klasboek lessons and attendance. */
  classSessions: Prisma.ClassSessionCreateManyInput[];
  classAttendance: Prisma.ClassAttendanceCreateManyInput[];
  /** v1.4.27: een korte geschiedenis in de auditlog (klassen, cursustoegang, klasbadges). */
  auditEvents: Prisma.AuditEventCreateManyInput[];
  /** v1.4.29: een melding van een leraar, met tijdlijn, om "een melding openen" te tonen. */
  feedbackTickets: Prisma.FeedbackTicketCreateManyInput[];
  feedbackComments: Prisma.FeedbackCommentCreateManyInput[];
};

type PlannedLesson = { id: string; courseIndex: number; lesson: DemoLesson; quizId?: string };
type Learner = { membershipId: string; name: string; first: string; engagement: number; accuracy: number; random: () => number };

/** Learners differ in how much they do: from very active (1) to just started (~0.2), mixed across classes. */
function engagementFor(index: number) {
  const pattern = [1, 0.85, 0.6, 0.95, 0.4, 0.75, 0.25, 0.9, 0.55, 0.7, 0.35, 0.8];
  return pattern[index % pattern.length]!;
}

/** Answers a learner gives: right with chance `accuracy`, otherwise a plausible mistake. */
function answerQuestion(question: AuthorQuizQuestion, right: boolean, openAnswer: string): QuizAnswer {
  if (question.type === "OPEN") return openAnswer;
  if (question.type === "WORD") return right ? question.word : [...question.word].slice(0, -1).join("");
  if (question.type === "MULTIPLE") {
    if (right) return question.correctIndexes;
    return [question.correctIndexes[0]!];
  }
  return right ? question.correctIndex : (question.correctIndex + 1) % question.options.length;
}

export function buildDemoPlan(now: Date, school: DemoSchool = yildizSchool): DemoPlan {
  const organizationId = randomUUID();
  const scope = { organizationId };
  const plan: DemoPlan = {
    organization: { id: organizationId, name: school.name, slug: school.slug, classbookEnabled: true, createdAt: new Date(now.getTime() - (DEMO_SEED_WEEKS + 2) * 7 * DAY) },
    users: [], memberships: [], teams: [], teamMemberships: [], courses: [], modules: [], lessons: [], quizzes: [], questions: [],
    teamAssignments: [], enrollments: [], completions: [], attempts: [], submissions: [], awards: [], classBadges: [], classBadgeAwards: [],
    classSessions: [], classAttendance: [], auditEvents: [], feedbackTickets: [], feedbackComments: [],
  };

  const userIdByKey = new Map<string, string>();
  const membershipByKey = new Map<string, string>();
  for (const person of school.staff) {
    const userId = randomUUID();
    const membershipId = randomUUID();
    userIdByKey.set(person.key, userId);
    membershipByKey.set(person.key, membershipId);
    plan.users.push({ id: userId, email: person.email, name: person.name });
    plan.memberships.push({
      id: membershipId, ...scope, userId, role: person.role, employeeName: person.name, jobTitle: person.jobTitle, department: person.department ?? null,
    });
  }

  const teamByKey = new Map<string, string>();
  for (const demoClass of school.classes) {
    const teamId = randomUUID();
    teamByKey.set(demoClass.key, teamId);
    plan.teams.push({ id: teamId, ...scope, name: demoClass.name, description: demoClass.description });
    for (const teacher of demoClass.teachers) {
      plan.teamMemberships.push({ id: randomUUID(), ...scope, teamId, membershipId: membershipByKey.get(teacher)! });
    }
  }

  const learners: Array<Learner & { classKey: string }> = [];
  for (const [index, person] of school.learners.entries()) {
    const userId = randomUUID();
    const membershipId = randomUUID();
    plan.users.push({ id: userId, email: person.email, name: person.name });
    plan.memberships.push({
      id: membershipId, ...scope, userId, role: "MEMBER", employeeName: person.name, employeeNumber: person.number,
      jobTitle: school.texts.learnerTitle, department: school.classes.find(({ key }) => key === person.classKey)!.name,
      // LMS-186 (#265): most learners show their rewards to their class.
      rewardsShared: index % 3 !== 2,
    });
    plan.teamMemberships.push({ id: randomUUID(), ...scope, teamId: teamByKey.get(person.classKey)!, membershipId });
    const engagement = engagementFor(index);
    learners.push({
      membershipId, name: person.name, first: person.name.split(" ")[0]!, classKey: person.classKey, engagement,
      accuracy: 0.55 + 0.4 * engagement, random: random(1000 + index),
    });
  }

  // Courses, modules, lessons and quizzes.
  const publishedAt = new Date(now.getTime() - (DEMO_SEED_WEEKS + 1) * 7 * DAY);
  const lessonsByCourse: PlannedLesson[][] = [];
  const quizById = new Map<string, DemoQuiz>();
  for (const [courseIndex, course] of school.courses.entries()) {
    const courseId = demoCourseId(courseIndex, school.slug);
    plan.courses.push({
      id: courseId, ...scope, title: course.title, description: course.description,
      status: course.published ? "PUBLISHED" : "DRAFT", publishedAt: course.published ? publishedAt : null,
      awardKind: course.awardKind, catalogListed: course.catalogListed,
    });
    const planned: PlannedLesson[] = [];
    for (const [moduleIndex, courseModule] of course.modules.entries()) {
      const moduleId = randomUUID();
      plan.modules.push({ id: moduleId, ...scope, courseId, title: courseModule.title, description: courseModule.description, position: moduleIndex + 1 });
      for (const [lessonIndex, lesson] of courseModule.lessons.entries()) {
        const lessonId = randomUUID();
        plan.lessons.push({
          id: lessonId, ...scope, moduleId, title: lesson.title, type: lesson.type, position: lessonIndex + 1,
          textContent: lesson.type === "TEXT" || lesson.type === "TASK" ? lesson.text : null,
          contentUrl: lesson.type === "LINK" ? lesson.url : null,
          taskCriteria: lesson.type === "TASK" ? lesson.criteria : [],
        });
        const entry: PlannedLesson = { id: lessonId, courseIndex, lesson };
        if (lesson.type === "QUIZ") {
          const { quiz } = lesson;
          if (!validQuizSettings({ kind: quiz.kind, maxAttempts: quiz.maxAttempts }, quiz.minimumScore, quiz.questions)) {
            throw new DemoSeedError(`Demo quiz "${lesson.title}" does not meet the quiz rules.`);
          }
          const quizId = randomUUID();
          entry.quizId = quizId;
          quizById.set(quizId, quiz);
          plan.quizzes.push({ id: quizId, ...scope, lessonId, kind: quiz.kind, minimumScore: quiz.minimumScore, maxAttempts: quiz.maxAttempts });
          for (const [questionIndex, question] of quiz.questions.entries()) {
            plan.questions.push({ id: randomUUID(), ...scope, quizId, position: questionIndex + 1, ...quizQuestionRow(question) });
          }
        }
        planned.push(entry);
      }
    }
    lessonsByCourse.push(planned);
    for (const classKey of course.classes) {
      plan.teamAssignments.push({ ...scope, courseId, teamId: teamByKey.get(classKey)!, createdAt: publishedAt });
    }
  }

  simulateProgress(plan, school, now, learners, lessonsByCourse, quizById, userIdByKey);
  planClassBadges(plan, school, now, learners, userIdByKey);
  planClassbook(plan, school, now, learners, userIdByKey);
  planAuditEvents(plan, userIdByKey.get("directeur")!);
  planFeedback(plan, school, now, userIdByKey);
  return plan;
}

/**
 * LMS-166: one Klasboek lesson per class per week on its own weekday, from `DEMO_SEED_WEEKS` weeks ago up to next week.
 * Past lessons have a note and attendance (active learners are nearly always there); lessons from today on are planned.
 */
function planClassbook(plan: DemoPlan, school: DemoSchool, now: Date, learners: Array<Learner & { classKey: string }>, teacherUserIds: Map<string, string>) {
  const organizationId = plan.organization.id!;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  const firstWeek = -DEMO_SEED_WEEKS;
  for (const [classIndex, demoClass] of school.classes.entries()) {
    const teamId = plan.teams[classIndex]!.id!;
    const teacher = teacherUserIds.get(demoClass.teachers[0]!)!;
    const roll = random(5000 + classIndex);
    const classLearners = learners.filter(({ classKey }) => classKey === demoClass.key);
    for (const [index, lesson] of school.classbookLessons.entries()) {
      const day = monday + (firstWeek + index) * 7 * DAY + ((demoClass.weekday + 6) % 7) * DAY;
      const date = new Date(day);
      const recorded = day < today;
      const [hours, minutes] = demoClass.startTime.split(":").map(Number) as [number, number];
      const lessonEnd = new Date(day + (hours + 3) * 3_600_000 + minutes * 60_000);
      const sessionId = randomUUID();
      plan.classSessions.push({
        id: sessionId, organizationId, teamId, date, startTime: demoClass.startTime, topic: lesson.topic,
        summary: recorded && lesson.summary ? lesson.summary : null, homework: lesson.homework,
        createdById: teacher, attendanceTakenAt: recorded ? lessonEnd : null,
        createdAt: new Date(Math.min(day - 7 * DAY, now.getTime())),
      });
      if (!recorded) continue;
      for (const learner of classLearners) {
        // The most active learners are always there (so the demo shows the attendance trophies); others miss now and then.
        const chance = learner.engagement >= 0.95 ? 1 : 0.6 + 0.4 * learner.engagement;
        const there = roll() < chance;
        const status = there ? (roll() < 0.12 && learner.engagement < 0.95 ? "LATE" : "PRESENT") : (roll() < 0.5 ? "EXCUSED" : "ABSENT");
        plan.classAttendance.push({
          sessionId, organizationId, membershipId: learner.membershipId, status,
          note: status === "LATE" ? school.texts.lateNote : status === "EXCUSED" ? school.texts.excusedNote : null,
          recordedById: teacher, recordedAt: lessonEnd, updatedAt: lessonEnd,
        });
      }
    }
  }
}

/** Saturday 11:00 UTC on or before `weeksAgo` weeks before `now`: badges are handed out in class. */
function classDay(now: Date, weeksAgo: number) {
  const date = new Date(now.getTime() - weeksAgo * 7 * DAY);
  const back = (date.getUTCDay() + 1) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - back, 11));
}

/** LMS-140: class badges, handed out by a teacher of the class to its most active learners. */
function planClassBadges(plan: DemoPlan, school: DemoSchool, now: Date, learners: Array<Learner & { classKey: string }>, teacherUserIds: Map<string, string>) {
  const organizationId = plan.organization.id!;
  for (const badge of school.classBadges) {
    const badgeId = randomUUID();
    const teacher = teacherUserIds.get(badge.teacher)!;
    const awardedAt = classDay(now, badge.awardedWeeksAgo);
    plan.classBadges.push({
      id: badgeId, organizationId, titleNl: badge.titleNl, titleTr: badge.titleTr, descriptionNl: badge.descriptionNl, descriptionTr: badge.descriptionTr,
      icon: badge.icon, grade: badge.grade, validityMonths: badge.validityMonths, createdById: teacher, createdAt: new Date(awardedAt.getTime() - DAY),
    });
    const receivers = learners
      .filter(({ classKey }) => badge.classes.includes(classKey))
      .sort((a, b) => b.engagement - a.engagement || a.name.localeCompare(b.name));
    const count = Math.max(1, Math.round(receivers.length * badge.share));
    for (const [index, learner] of receivers.slice(0, count).entries()) {
      let approvedAt = awardedAt;
      let expiresAt = classBadgeExpiry(approvedAt, badge.validityMonths);
      // Some expired grants were approved again on the last class day.
      if (badge.renewedEvery && expiresAt && expiresAt < now && index % badge.renewedEvery === 0) {
        approvedAt = classDay(now, 0) < now ? classDay(now, 0) : classDay(now, 1);
        expiresAt = classBadgeExpiry(approvedAt, badge.validityMonths);
      }
      plan.classBadgeAwards.push({
        id: randomUUID(), organizationId, badgeId, membershipId: learner.membershipId, awardedById: teacher,
        note: badge.notes ? badge.notes[index % badge.notes.length]! : null, awardedAt, approvedAt, expiresAt,
      });
    }
  }
}

/**
 * v1.4.27 (#215d): de auditlog vertelt hoe de school is opgezet, zoals de echte acties het vastleggen.
 * Elke gebeurtenis krijgt een eigen minuut, zodat de volgorde vast is (de id's wisselen per seed).
 */
function planAuditEvents(plan: DemoPlan, directorUserId: string) {
  const organizationId = plan.organization.id!;
  const start = new Date(plan.organization.createdAt!).getTime();
  const minute = 60_000;
  for (const [index, team] of plan.teams.entries()) {
    plan.auditEvents.push({ id: randomUUID(), organizationId, actorUserId: directorUserId, action: "TEAM_CREATED", targetId: team.id!, createdAt: new Date(start + (index + 1) * minute) });
  }
  for (const [index, assignment] of plan.teamAssignments.entries()) {
    plan.auditEvents.push({
      id: randomUUID(), organizationId, actorUserId: directorUserId, action: "COURSE_TEAM_GRANTED", targetId: assignment.courseId, relatedId: assignment.teamId,
      createdAt: new Date(new Date(assignment.createdAt!).getTime() + (index + 1) * minute),
    });
  }
  // Een greep uit de klasbadges, zodat de lijst kort en leesbaar blijft.
  for (const [index, award] of plan.classBadgeAwards.slice(0, 8).entries()) {
    plan.auditEvents.push({
      id: randomUUID(), organizationId, actorUserId: award.awardedById, action: "CLASS_BADGE_AWARDED", targetId: award.id!, relatedId: award.membershipId,
      createdAt: new Date(new Date(award.awardedAt!).getTime() + (index + 1) * minute),
    });
  }
}

/** v1.4.29 (#216): een leraar meldt een fout in een quiz; de status staat op In beoordeling. */
function planFeedback(plan: DemoPlan, school: DemoSchool, now: Date, userIdByKey: Map<string, string>) {
  const organizationId = plan.organization.id!;
  const { author, language, comment, ...report } = school.texts.feedback;
  const authorUserId = userIdByKey.get(author)!;
  const course = plan.courses.find(({ status }) => status === "PUBLISHED")!;
  const reportedAt = new Date(now.getTime() - 2 * DAY);
  const ticketId = randomUUID();
  plan.feedbackTickets.push({
    id: ticketId, organizationId, authorUserId, authorRole: "COACH", category: "BUG", status: "IN_REVIEW", priority: "HIGH",
    ...report,
    courseId: course.id, courseTitleSnapshot: course.title, pagePath: "/learn/courses", viewport: "390 x 844", appVersion: "demo", language,
    createdAt: reportedAt,
  });
  plan.feedbackComments.push(
    { id: randomUUID(), ticketId, authorUserId: userIdByKey.get("directeur")!, kind: "STATUS_CHANGE", fromValue: "NEW", toValue: "IN_REVIEW", createdAt: new Date(reportedAt.getTime() + DAY) },
    { id: randomUUID(), ticketId, authorUserId, kind: "COMMENT", body: comment, createdAt: new Date(reportedAt.getTime() + DAY + 3_600_000) },
  );
}

/** Walks every learner through their courses on the weekends before `now`. */
function simulateProgress(
  plan: DemoPlan,
  school: DemoSchool,
  now: Date,
  learners: Array<Learner & { classKey: string }>,
  lessonsByCourse: PlannedLesson[][],
  quizById: Map<string, DemoQuiz>,
  teacherUserIds: Map<string, string>,
) {
  const organizationId = plan.organization.id!;
  const days = demoDays(now);
  const catalogCourse = school.courses.findIndex((course) => course.catalogListed);

  for (const [learnerIndex, learner] of learners.entries()) {
    const roll = learner.random;
    const ages = school.classes.find(({ key }) => key === learner.classKey)!.ages;
    const learnerAge = ages ? ages[0] + (learnerIndex % (ages[1] - ages[0] + 1)) : 8 + (learnerIndex % 8);
    const courseIndexes = school.courses.flatMap((course, index) => course.published && course.classes.includes(learner.classKey) ? [index] : []);
    // A few younger, very active learners also enrol themselves in the catalogue course.
    if (catalogCourse >= 0 && !courseIndexes.includes(catalogCourse) && learner.engagement >= 0.9) {
      courseIndexes.push(catalogCourse);
      plan.enrollments.push({ organizationId, courseId: plan.courses[catalogCourse]!.id!, membershipId: learner.membershipId, createdAt: days[0]?.start });
    }
    const queues = courseIndexes.map((index) => [...lessonsByCourse[index]!]);
    /** When each lesson counts as done for this learner (content read, quiz passed, task approved). */
    const doneAt = new Map<string, Date>();
    const attemptsUsed = new Map<string, number>();
    // Less active learners start later in the term and get less far; the most active ones finish everything.
    const firstDay = Math.floor((1 - learner.engagement) * days.length * 0.4);
    const totalLessons = queues.reduce((sum, items) => sum + items.length, 0);
    const target = Math.min(totalLessons, Math.round(totalLessons * (0.15 + 0.9 * learner.engagement)));
    const weekendsLeft = days.slice(firstDay).filter(({ weekend }) => weekend).length;
    // Lessons per weekend day, spread so that active learners are still busy in the most recent weeks.
    const perSession = target / Math.max(1, weekendsLeft * (0.45 + 0.5 * learner.engagement));
    let finished = 0;

    for (let dayIndex = firstDay; dayIndex < days.length && finished < target; dayIndex += 1) {
      const day = days[dayIndex]!;
      const chance = day.weekend ? 0.45 + 0.5 * learner.engagement : 0.05 * learner.engagement;
      if (roll() > chance) continue;
      let at = new Date(day.start.getTime() + Math.floor(roll() * 90) * 60 * 1000);
      const steps = day.weekend ? Math.floor(perSession) + (roll() < perSession % 1 ? 1 : 0) : 1;
      for (let step = 0; step < steps && finished < target; step += 1) {
        const queue = queues.filter((items) => items.length > 0);
        if (queue.length === 0) break;
        const items = queue[(dayIndex + step) % queue.length]!;
        const item = items[0]!;
        at = new Date(at.getTime() + (8 + Math.floor(roll() * 15)) * 60 * 1000);
        if (at.getTime() >= now.getTime()) break;
        const before = items.length;
        // A teacher checks open answers and tasks one to five days later.
        const reviewAt = new Date(at.getTime() + (1 + Math.floor(roll() * 5)) * DAY + 3 * 60 * 60 * 1000);
        const reviewed = reviewAt.getTime() < now.getTime();
        const teacher = item.lesson.type === "QUIZ" || item.lesson.type === "TASK" ? teacherUserIds.get(item.lesson.teacher)! : null;

        if (item.lesson.type === "TEXT" || item.lesson.type === "LINK") {
          plan.completions.push({ organizationId, lessonId: item.id, membershipId: learner.membershipId, completedAt: at });
          doneAt.set(item.id, at);
          items.shift();
        } else if (item.lesson.type === "QUIZ") {
          const quiz = quizById.get(item.quizId!)!;
          const used = (attemptsUsed.get(item.quizId!) ?? 0) + 1;
          attemptsUsed.set(item.quizId!, used);
          // A retry goes better: the learner has looked at the lesson again.
          const accuracy = Math.min(0.98, learner.accuracy + 0.15 * (used - 1));
          const answers = quiz.questions.map((question) => {
            const openAnswers = school.openAnswersByPrompt?.[question.prompt] ?? school.openAnswers;
            return answerQuestion(question, roll() < accuracy, openAnswers[(learnerIndex + used) % openAnswers.length]!);
          });
          const graded = gradeQuizAnswers(quiz.questions, answers);
          if (!graded) throw new DemoSeedError(`Demo answers do not fit quiz "${item.lesson.title}".`);
          const hasOpen = graded.some((answer) => answer.correct === null);
          const checked: GradedQuizAnswer[] = hasOpen && reviewed
            ? graded.map((answer) => answer.correct === null ? { ...answer, correct: roll() < accuracy } : answer)
            : graded;
          const score = quizScore(checked);
          const pendingReview = hasOpen && !reviewed;
          plan.attempts.push({
            id: randomUUID(), organizationId, quizId: item.quizId!, membershipId: learner.membershipId, submissionId: randomUUID(),
            selections: checked.map((answer) => typeof answer.answer === "number" ? answer.answer : -1),
            answers: checked as unknown as Prisma.InputJsonValue,
            questions: quizQuestionSnapshot(quiz.questions.map(quizQuestionRow)) as unknown as Prisma.InputJsonValue,
            pendingReview, reviewedAt: hasOpen && reviewed ? reviewAt : null, reviewedById: hasOpen && reviewed ? teacher : null,
            score, totalQuestions: quiz.questions.length, createdAt: at,
          });
          const passed = !pendingReview && (quiz.minimumScore === null || score * 100 >= quiz.minimumScore * quiz.questions.length);
          if (passed) doneAt.set(item.id, hasOpen ? reviewAt : at);
          const outOfAttempts = quiz.maxAttempts !== null && used >= quiz.maxAttempts;
          // Without a pass the learner tries again on a later weekend, unless the attempts are used up or the result waits for a teacher.
          if (passed || pendingReview || outOfAttempts) items.shift();
          else break;
        } else {
          const submitted = plan.submissions.filter((row) => row.lessonId === item.id && row.membershipId === learner.membershipId).length;
          const text = (item.lesson.answers?.[learnerIndex % item.lesson.answers.length] ?? school.taskAnswers[item.courseIndex % school.taskAnswers.length]!)
            .replace("{first}", learner.first).replace("{age}", String(learnerAge));
          // The first try of some learners is too short and is sent back.
          const rejected = reviewed && submitted === 0 && roll() > 0.75;
          const status = !reviewed ? "PENDING" : rejected ? "REJECTED" : "APPROVED";
          plan.submissions.push({
            id: randomUUID(), organizationId, lessonId: item.id, membershipId: learner.membershipId, requestId: randomUUID(),
            text: rejected ? text.split(".")[0]! + "." : text, status,
            feedback: status === "APPROVED" ? school.taskFeedback.approved[learnerIndex % school.taskFeedback.approved.length]! : status === "REJECTED" ? school.taskFeedback.rejected : null,
            reviewedAt: reviewed ? reviewAt : null, reviewerId: reviewed ? teacher : null, createdAt: at,
          });
          if (status === "APPROVED") doneAt.set(item.id, reviewAt);
          if (status !== "REJECTED") items.shift();
          else break;
        }
        if (items.length < before) finished += 1;
      }
    }

    for (const courseIndex of courseIndexes) {
      const course = school.courses[courseIndex]!;
      const lessons = lessonsByCourse[courseIndex]!;
      if (!course.awardKind || !lessons.every(({ id }) => doneAt.has(id))) continue;
      const issuedAt = new Date(Math.max(...lessons.map(({ id }) => doneAt.get(id)!.getTime())));
      plan.awards.push({
        id: randomUUID(), organizationId, courseId: plan.courses[courseIndex]!.id!, membershipId: learner.membershipId, kind: course.awardKind,
        courseTitle: course.title, organizationName: school.name, recipientName: learner.name,
        issuedAt,
      });
    }
  }
}

export function demoAccounts(school: DemoSchool = yildizSchool) {
  return [
    ...school.staff.map(({ email, name, role }) => ({ email, name, role })),
    ...school.learners.map(({ email, name }) => ({ email, name, role: "MEMBER" as const })),
  ];
}
