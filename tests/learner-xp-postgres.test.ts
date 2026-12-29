import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { createLearnerAwardProfileStore } from "../src/lib/learner-award-profile-prisma-store.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("XP is derived from progress, counted per Brussels week and scoped to active learners of one organization", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the XP integration test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const store = createLearnerAwardProfileStore(db);
  const orgA = crypto.randomUUID();
  const orgB = crypto.randomUUID();
  const userIds = Array.from({ length: 5 }, () => crypto.randomUUID());
  const [learnerUser, peerUser, inactiveUser, coachUser, outsiderUser] = userIds as [string, string, string, string, string];
  // Wednesday 9 December 2026, 13:00 in Brussels; the week starts on Monday 7 December 00:00 Brussels (6 December 23:00 UTC).
  const now = new Date("2026-12-09T12:00:00Z");
  const thisWeek = new Date("2026-12-06T23:30:00Z");
  const lastWeek = new Date("2026-12-06T22:30:00Z");
  let seeded = false;
  try {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    assert.equal(database?.name, "lms_platform_test");
    seeded = true;
    await db.organization.createMany({ data: [orgA, orgB].map((id) => ({ id, slug: id, name: "XP organization" })) });
    await db.user.createMany({ data: userIds.map((id, index) => ({ id, email: `${id}@example.test`, name: `XP ${index}` })) });
    const learner = await db.organizationMembership.create({ data: { organizationId: orgA, userId: learnerUser, employeeName: "Lotte" } });
    const peer = await db.organizationMembership.create({ data: { organizationId: orgA, userId: peerUser } });
    const inactive = await db.organizationMembership.create({ data: { organizationId: orgA, userId: inactiveUser, active: false } });
    const coach = await db.organizationMembership.create({ data: { organizationId: orgA, userId: coachUser, role: "COACH" } });
    const outsider = await db.organizationMembership.create({ data: { organizationId: orgB, userId: outsiderUser } });
    // v1.4.10: the leaderboard shows the learner's own class only.
    const classA = await db.team.create({ data: { organizationId: orgA, name: "Klas A" } });
    const classB = await db.team.create({ data: { organizationId: orgB, name: "Klas B" } });
    await db.teamMembership.createMany({ data: [
      ...[learner, peer, inactive, coach].map(({ id }) => ({ organizationId: orgA, teamId: classA.id, membershipId: id })),
      { organizationId: orgB, teamId: classB.id, membershipId: outsider.id },
    ] });

    const course = await db.course.create({ data: { organizationId: orgA, title: "XP course", status: "PUBLISHED", publishedAt: now } });
    const courseModule = await db.courseModule.create({ data: { organizationId: orgA, courseId: course.id, position: 1, title: "Module" } });
    const lesson = (position: number, type: "TEXT" | "QUIZ" | "TASK") => db.lesson.create({
      data: { organizationId: orgA, moduleId: courseModule.id, position, title: `Lesson ${position}`, type, textContent: type === "QUIZ" ? null : "Content" },
    });
    const [textOne, textTwo, quizLesson, taskLesson] = [await lesson(1, "TEXT"), await lesson(2, "TEXT"), await lesson(3, "QUIZ"), await lesson(4, "TASK")];
    const quiz = await db.quiz.create({ data: { organizationId: orgA, lessonId: quizLesson.id } });

    const everyone = [learner, peer, inactive, coach];
    for (const member of everyone) {
      await db.lessonCompletion.create({ data: { organizationId: orgA, lessonId: textOne.id, membershipId: member.id, completedAt: lastWeek } });
    }
    await db.lessonCompletion.createMany({ data: [
      { organizationId: orgA, lessonId: textTwo.id, membershipId: learner.id, completedAt: thisWeek },
      // A completion row on a quiz lesson does not count as a content lesson.
      { organizationId: orgA, lessonId: quizLesson.id, membershipId: learner.id, completedAt: thisWeek },
    ] });
    const attempt = (score: number, createdAt: Date) => ({
      organizationId: orgA, quizId: quiz.id, membershipId: learner.id, submissionId: crypto.randomUUID(),
      selections: [0, 0, 0, 0, 0], score, totalQuestions: 5, createdAt,
    });
    await db.quizAttempt.createMany({ data: [attempt(2, lastWeek), attempt(4, thisWeek), attempt(4, now), attempt(1, now)] });
    const submission = (status: "APPROVED" | "PENDING" | "REJECTED", reviewedAt: Date | null) => ({
      organizationId: orgA, lessonId: taskLesson.id, membershipId: learner.id, requestId: crypto.randomUUID(),
      text: "Answer", status, reviewedAt, createdAt: lastWeek,
      reviewerId: reviewedAt ? coachUser : null, feedback: status === "REJECTED" ? "Try again" : null,
    });
    await db.taskSubmission.createMany({ data: [
      submission("REJECTED", lastWeek), submission("APPROVED", lastWeek),
    ] });
    const award = (membershipId: string, organizationId: string, kind: "BADGE" | "CERTIFICATE", courseId: string, issuedAt: Date) => ({
      organizationId, courseId, membershipId, kind, courseTitle: "XP course", organizationName: "XP", recipientName: "XP", issuedAt,
    });
    await db.courseAward.create({ data: award(learner.id, orgA, "CERTIFICATE", course.id, thisWeek) });
    await db.courseAward.create({ data: award(peer.id, orgA, "BADGE", course.id, lastWeek) });
    await db.courseAward.create({ data: award(inactive.id, orgA, "CERTIFICATE", course.id, thisWeek) });
    const outsideCourse = await db.course.create({ data: { organizationId: orgB, title: "Outside" } });
    await db.courseAward.create({ data: award(outsider.id, orgB, "CERTIFICATE", outsideCourse.id, thisWeek) });

    // Learner: 2 lessons (20) + best quiz 4 × 2 (8) + the approved task (20) + certificate (100) = 148,
    // plus trophies Eerste stap, Quizstarter, Aan de slag, Eerste badge (4 × 15) and Gediplomeerd (40) = 248.
    // This week: lesson (10) + quiz improvement attempt (8) + certificate (100) + Eerste badge (15) + Gediplomeerd (40) = 173; the task was approved last week and rejected work earns nothing.
    const board = await store.getLeaderboard({ organizationId: orgA, userId: learnerUser }, now);
    assert.ok(board);
    assert.equal(board.viewerId, learner.id);
    assert.equal(board.enabled, true);
    // v1.4.16 (#213): "Jouw week" adds up to the viewer's XP this week, split by source.
    assert.equal(board.viewerWeek?.xp, 173);
    assert.equal(Object.values(board.viewerWeek?.sources ?? {}).reduce((sum, { xp }) => sum + xp, 0), 173);
    assert.deepEqual(board.classes.map(({ id, name }) => [id, name]), [[classA.id, "Klas A"]]);
    const byId = new Map(board.classes[0]!.members.map((member) => [member.id, member]));
    // Inactive members and staff in the class never appear.
    assert.deepEqual([...byId.keys()].sort(), [learner.id, peer.id].sort());
    // Everything happened in December, so this month equals all time here.
    assert.deepEqual(byId.get(learner.id), { id: learner.id, name: "Lotte", xp: 248, board: { xp: 248, weekXp: 173, monthXp: 248 } });
    assert.deepEqual(byId.get(peer.id), { id: peer.id, name: "XP 1", xp: 90, board: { xp: 90, weekXp: 0, monthXp: 90 } });

    // v1.4.12 (#209): the home page shows the first name, level XP, this week and weeks in a row.
    const home = await store.getHome({ organizationId: orgA, userId: learnerUser }, now);
    assert.equal(home?.firstName, "Lotte");
    assert.equal(home?.xp, 248);
    assert.equal(home?.weekXp, 173);
    assert.ok((home?.activeWeeks ?? 0) >= 1);
    assert.equal(await store.getHome({ organizationId: orgA, userId: coachUser }, now), null);
    assert.equal(await store.getHome({ organizationId: orgA, userId: inactiveUser }, now), null);

    const own = await store.getOwn({ organizationId: orgA, userId: learnerUser });
    assert.equal(own?.xp, 248);
    assert.deepEqual(own?.trophies.filter((trophy) => trophy.earned).map(({ id }) => id),
      ["eerste-stap", "quizstarter", "aan-de-slag", "eerste-badge", "gediplomeerd"]);
    assert.deepEqual(own?.trophies.find(({ id }) => id === "gediplomeerd")?.earnedAt, thisWeek);
    // Best quiz score 4 of 5 (80%) puts the certificate on silver.
    assert.deepEqual(own?.awards.map(({ kind, tier }) => [kind, tier]), [["CERTIFICATE", "SILVER"]]);
    // v1.4.15 (#212): the profile header names the class and the school, never a class of another school.
    assert.deepEqual([own?.classNames, own?.schoolName], [["Klas A"], "XP organization"]);
    assert.equal(own?.awards[0]?.courseId, course.id);
    const shared = await store.getShared({ organizationId: orgA, userId: peerUser }, learner.id);
    assert.equal(shared?.xp, 248);
    assert.deepEqual(shared?.classNames, ["Klas A"]);
    // LMS-186 (#265): rewards stay hidden until the learner shares them, and the teacher's note never leaves.
    assert.equal(shared?.rewards, null);
    const badge = await db.classBadge.create({ data: { organizationId: orgA, titleNl: "Dua", icon: "STAR", grade: "GOLD", createdById: coachUser } });
    const badgeAward = await db.classBadgeAward.create({ data: { organizationId: orgA, badgeId: badge.id, membershipId: learner.id, awardedById: coachUser, note: "Vertrouwelijk" } });
    await db.organizationMembership.update({ where: { id: learner.id }, data: { rewardsShared: true } });
    const open = await store.getShared({ organizationId: orgA, userId: peerUser }, learner.id);
    assert.ok((open?.rewards?.trophies.length ?? 0) >= 5);
    assert.ok(open?.rewards?.trophies.every((trophy) => trophy.earned));
    assert.deepEqual(open?.rewards?.awards.map(({ kind }) => kind), ["CERTIFICATE"]);
    assert.deepEqual(open?.rewards?.classBadges.map(({ note }) => note), [null]);
    assert.doesNotMatch(JSON.stringify(open), /Vertrouwelijk/);
    assert.equal((await store.getOwn({ organizationId: orgA, userId: learnerUser }))?.classBadges[0]?.note, "Vertrouwelijk");
    await db.classBadgeAward.delete({ where: { id: badgeAward.id } });
    // Same school, no class in common (or only an archived one): not found.
    await db.team.update({ where: { id: classA.id }, data: { archivedAt: now } });
    assert.equal(await store.getShared({ organizationId: orgA, userId: peerUser }, learner.id), null);
    await db.team.update({ where: { id: classA.id }, data: { archivedAt: null } });
    assert.equal(await store.getShared({ organizationId: orgA, userId: learnerUser }, inactive.id), null);
    assert.equal(await store.getShared({ organizationId: orgA, userId: learnerUser }, coach.id), null);
    assert.equal(await store.getShared({ organizationId: orgB, userId: outsiderUser }, learner.id), null);

    // A learner with XP but no awards has a visible profile; one without XP or awards does not.
    await db.courseAward.deleteMany({ where: { membershipId: peer.id } });
    assert.equal((await store.getShared({ organizationId: orgA, userId: learnerUser }, peer.id))?.xp, 25);
    await db.lessonCompletion.deleteMany({ where: { membershipId: peer.id } });
    assert.equal(await store.getShared({ organizationId: orgA, userId: learnerUser }, peer.id), null);

    const outside = await store.getLeaderboard({ organizationId: orgB, userId: outsiderUser }, now);
    assert.deepEqual(outside?.classes[0]?.members, [{ id: outsider.id, name: "XP 4", xp: 155, board: { xp: 155, weekXp: 155, monthXp: 155 } }]);

    // v2.0.34: only the class is read; deriving XP for the whole school made every page wait.
    const schoolmate = await db.organizationMembership.create({ data: { organizationId: orgA, userId: outsiderUser } });
    const queryParams: string[] = [];
    const logged = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }), log: [{ emit: "event", level: "query" }] });
    logged.$on("query", ({ params }) => queryParams.push(params));
    await createLearnerAwardProfileStore(logged).getLeaderboard({ organizationId: orgA, userId: learnerUser }, now);
    await logged.$disconnect();
    assert.ok(queryParams.some((params) => params.includes(peer.id)));
    assert.ok(queryParams.every((params) => !params.includes(schoolmate.id)));
    await db.organizationMembership.delete({ where: { id: schoolmate.id } });

    // A second class gives a second board with only its own learners.
    const classA2 = await db.team.create({ data: { organizationId: orgA, name: "Klas A2" } });
    await db.teamMembership.create({ data: { organizationId: orgA, teamId: classA2.id, membershipId: learner.id } });
    const two = await store.getLeaderboard({ organizationId: orgA, userId: learnerUser }, now);
    assert.deepEqual(two?.classes.map(({ name, members }) => [name, members.map(({ id }) => id).sort()]), [
      ["Klas A", [learner.id].sort()], ["Klas A2", [learner.id]],
    ]);
    // Without a class there is nothing to compare; with the school switch off there is no board at all.
    await db.teamMembership.deleteMany({ where: { membershipId: peer.id } });
    assert.deepEqual((await store.getLeaderboard({ organizationId: orgA, userId: peerUser }, now))?.classes, []);
    await db.organization.update({ where: { id: orgA }, data: { leaderboardEnabled: false } });
    assert.deepEqual(await store.getLeaderboard({ organizationId: orgA, userId: learnerUser }, now), { viewerId: learner.id, enabled: false, classes: [] });
  } finally {
    if (seeded) {
      await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await db.$disconnect();
  }
});
