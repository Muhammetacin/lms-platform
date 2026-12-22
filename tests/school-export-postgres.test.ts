import assert from "node:assert/strict";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { QUIZ_ATTEMPT_BATCH, collectSchoolData, schoolExportFiles } from "../src/lib/school-export.ts";
import { zipStream } from "../src/lib/zip-stream.ts";
import { readZip } from "./support-zip.ts";

const dbUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL school export: complete, only this school, no secrets", {
  skip: !dbUrl && process.env.CI !== "true",
}, async () => {
  if (!dbUrl) throw new Error("TEST_DATABASE_URL is required for the school export test.");
  assert.equal(new URL(dbUrl).pathname, "/lms_platform_test");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
  const mark = crypto.randomUUID().slice(0, 8);
  const orgIds: string[] = [];
  const userIds: string[] = [];

  async function fillSchool(label: string) {
    const org = await db.organization.create({ data: { name: `${label} school`, slug: crypto.randomUUID(), classbookEnabled: true } });
    orgIds.push(org.id);
    const organizationId = org.id;
    const member = async (role: "OWNER" | "COACH" | "MEMBER", name: string) => {
      const user = await db.user.create({ data: { email: `${label}-${name}-${mark}@example.test`.toLowerCase(), name, passwordCredential: { create: { passwordHash: `hash-${label}` } } } });
      userIds.push(user.id);
      return db.organizationMembership.create({ data: { userId: user.id, organizationId, role, employeeName: `${label} ${name}` } });
    };
    const owner = await member("OWNER", "Directeur");
    const learner = await member("MEMBER", "Leerling");
    await db.employeeInvitation.create({ data: { userId: learner.userId, organizationId, membershipId: learner.id, tokenHash: `token-${label}-${mark}`, expiresAt: new Date() } });
    await db.learnerProfilePhoto.create({ data: { membershipId: learner.id, mediaType: "image/png", bytes: Buffer.from(`${label} photo`) } });
    const team = await db.team.create({ data: { organizationId, name: `${label} klas` } });
    await db.teamMembership.create({ data: { organizationId, teamId: team.id, membershipId: learner.id } });
    const course = await db.course.create({ data: { organizationId, title: `${label} cursus`, status: "PUBLISHED", publishedAt: new Date() } });
    await db.courseTeamAssignment.create({ data: { organizationId, courseId: course.id, teamId: team.id } });
    const courseModule = await db.courseModule.create({ data: { organizationId, courseId: course.id, title: `${label} module`, position: 1 } });
    const lesson = (type: "IMAGE" | "QUIZ" | "TASK", position: number) => db.lesson.create({ data: { organizationId, moduleId: courseModule.id, title: `${label} ${type}`, type, position } });
    const image = await lesson("IMAGE", 1);
    const quizLesson = await lesson("QUIZ", 2);
    const task = await lesson("TASK", 3);
    await db.lessonUpload.create({ data: { lessonId: image.id, name: "../plaat.png", mediaType: "image/png", bytes: Buffer.from(`${label} image`) } });
    await db.lessonCompletion.create({ data: { organizationId, lessonId: image.id, membershipId: learner.id } });
    const quiz = await db.quiz.create({ data: { organizationId, lessonId: quizLesson.id, questions: { create: [{ position: 1, prompt: `${label} vraag`, options: ["a", "b"], correctIndex: 0 }] } } });
    await db.quizAttempt.createMany({ data: Array.from({ length: QUIZ_ATTEMPT_BATCH + 1 }, () => ({ organizationId, quizId: quiz.id, membershipId: learner.id, submissionId: crypto.randomUUID(), selections: [0], score: 1, totalQuestions: 1 })) });
    await db.taskSubmission.create({ data: { organizationId, lessonId: task.id, membershipId: learner.id, requestId: crypto.randomUUID(), text: `=${label} antwoord`, status: "APPROVED", feedback: "Mooi", reviewerId: owner.id, reviewedAt: new Date() } });
    await db.courseAward.create({ data: { organizationId, courseId: course.id, membershipId: learner.id, kind: "CERTIFICATE", courseTitle: course.title, organizationName: org.name, recipientName: "Leerling" } });
    const badge = await db.classBadge.create({ data: { organizationId, titleNl: `${label} badge`, icon: "STAR", grade: "GOLD", createdById: owner.userId } });
    await db.classBadgeAward.create({ data: { organizationId, badgeId: badge.id, membershipId: learner.id, awardedById: owner.userId, note: `${label} notitie` } });
    const session = await db.classSession.create({ data: { organizationId, teamId: team.id, date: new Date("2026-12-19"), topic: `${label} onderwerp`, createdById: owner.userId } });
    await db.classAttendance.create({ data: { organizationId, sessionId: session.id, membershipId: learner.id, status: "EXCUSED", note: "Ziek", recordedById: owner.userId } });
    await db.feedbackTicket.create({ data: {
      organizationId, authorUserId: owner.userId, category: "BUG", priority: "URGENT", title: `${label} melding`, description: "Werkt niet",
      comments: { create: [{ kind: "COMMENT", body: `${label} zichtbaar` }, { kind: "INTERNAL_NOTE", body: `${label} intern` }] },
    } });
    await db.auditEvent.create({ data: { organizationId, actorUserId: owner.userId, action: "TEAM_CREATED", targetId: team.id } });
    await db.aiGeneration.create({ data: { organizationId, userId: owner.userId, kind: "QUIZ", model: `${label}-model`, sourceLessonIds: [], request: {}, costMicroUsd: 1 } });
    return org;
  }

  try {
    const own = await fillSchool("Eigen");
    await fillSchool("Vreemd");
    const data = await db.$transaction((transaction) => collectSchoolData(transaction, own.id, new Date(Date.now() + 1000)), { isolationLevel: "RepeatableRead" });
    assert.ok(data);
    const parts: Uint8Array[] = [];
    for await (const chunk of zipStream(schoolExportFiles(db, data, "nl"))) parts.push(chunk);
    const files = readZip(Buffer.concat(parts));

    assert.deepEqual([...files.keys()].sort(), [
      "LEESMIJ.txt", "json/gegevens.json", "json/quizantwoorden-1.json", "json/quizantwoorden-2.json",
      "lesbestanden/1 Eigen cursus/1 Eigen IMAGE/plaat.png", "profielfotos/2 Eigen Leerling.png",
      ...["afgeronde-lessen", "auditlog", "certificaten-en-cursusbadges", "cursussen", "cursustoegang", "klasbadges", "klasboek-aanwezigheid",
        "klasboek-lessen", "klassen", "leden", "meldingen", "opdrachten", "quizresultaten"].map((name) => `tabellen/${name}.csv`),
    ].sort());

    const table = (name: string) => files.get(`tabellen/${name}.csv`)!.toString();
    assert.match(table("leden"), /"Eigen Leerling";"eigen-leerling-.*"Eigen klas"/);
    assert.match(table("klassen"), /"Eigen klas";.*"Eigen Leerling"/);
    assert.match(table("cursussen"), /"Eigen cursus";"ja";"Eigen module";"Eigen IMAGE";"afbeelding"/);
    assert.match(table("cursustoegang"), /"Eigen cursus";"Eigen klas"/);
    assert.match(table("afgeronde-lessen"), /"Eigen Leerling";.*"Eigen cursus";"Eigen IMAGE"/);
    assert.equal(table("quizresultaten").match(/"Eigen QUIZ"/g)?.length, QUIZ_ATTEMPT_BATCH + 1);
    assert.match(table("opdrachten"), /"'=Eigen antwoord";"goedgekeurd";"Mooi"/);
    assert.match(table("certificaten-en-cursusbadges"), /"Eigen cursus";"certificaat"/);
    assert.match(table("klasbadges"), /"Eigen badge";"goud";"Eigen Leerling";.*"Eigen notitie";"Eigen Directeur"/);
    assert.match(table("klasboek-lessen"), /"2026-12-19";;"Eigen klas";"Eigen onderwerp"/);
    assert.match(table("klasboek-aanwezigheid"), /"Eigen Leerling";.*"gewettigd afwezig";"Ziek"/);
    assert.match(table("meldingen"), /"Eigen melding";"Werkt niet";"Eigen zichtbaar"/);
    assert.match(table("auditlog"), /"Eigen Directeur";"Klas aangemaakt";"Eigen klas"/);
    assert.equal(files.get("lesbestanden/1 Eigen cursus/1 Eigen IMAGE/plaat.png")?.toString(), "Eigen image");
    assert.equal(files.get("profielfotos/2 Eigen Leerling.png")?.toString(), "Eigen photo");
    const answers = [1, 2].flatMap((part) => JSON.parse(files.get(`json/quizantwoorden-${part}.json`)!.toString()) as Array<{ id: string }>);
    assert.equal(new Set(answers.map(({ id }) => id)).size, QUIZ_ATTEMPT_BATCH + 1);
    assert.equal(JSON.parse(files.get("json/gegevens.json")!.toString()).courses[0].modules[0].lessons[1].quiz.questions[0].prompt, "Eigen vraag");

    const everything = [...files].map(([name, content]) => `${name}\n${content.toString()}`).join("\n");
    for (const forbidden of [/vreemd/i, /hash-/, /passwordHash|tokenHash/, /token-Eigen/, /Eigen intern/, /URGENT/, /Eigen-model|costMicroUsd/]) {
      assert.doesNotMatch(everything, forbidden);
    }
    assert.equal(await collectSchoolData(db, crypto.randomUUID()), null);
  } finally {
    await db.organization.deleteMany({ where: { id: { in: orgIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
