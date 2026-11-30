import type { BrowserContext } from "@playwright/test";
import { Pool } from "pg";
import { hashPassword } from "../../src/lib/auth-core.ts";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test, type E2EUser } from "./support/fixtures.ts";
import { addLesson, addModule, apiRequest, createCourse, lessonCard, login, saveLessonText } from "./support/flows.ts";

async function seedColleague(db: Pool, organizationId: string, id: string, name: string): Promise<E2EUser> {
  const email = `${id}@example.test`;
  const password = `Lms121-${crypto.randomUUID()}-pass`;
  const passwordHash = await hashPassword(password);
  await db.query(`
    WITH account AS (
      INSERT INTO "User" (id, email, name, "updatedAt") VALUES ($1, $2, $3, now()) RETURNING id
    ), credential AS (
      INSERT INTO "PasswordCredential" (id, "userId", "passwordHash", "updatedAt")
      SELECT $4, id, $5, now() FROM account
    )
    INSERT INTO "OrganizationMembership" (id, "userId", "organizationId", "updatedAt")
    SELECT $6, id, $7, now() FROM account
  `, [id, email, name, crypto.randomUUID(), passwordHash, crypto.randomUUID(), organizationId]);
  return { email, password, role: "MEMBER" };
}

async function courseHistory(db: Pool, organizationId: string, courseId: string, membershipId: string) {
  const { rows } = await db.query(`
    WITH course_lessons AS (
      SELECT lesson.id FROM "Lesson" lesson
      JOIN "CourseModule" module ON module.id = lesson."moduleId"
        AND module."organizationId" = lesson."organizationId"
      WHERE module."organizationId" = $1 AND module."courseId" = $2
    )
    SELECT
      (SELECT jsonb_agg(to_jsonb(e)) FROM "CourseEnrollment" e
        WHERE e."organizationId" = $1 AND e."courseId" = $2 AND e."membershipId" = $3) AS enrollments,
      (SELECT jsonb_agg(to_jsonb(c) ORDER BY c."lessonId") FROM "LessonCompletion" c
        WHERE c."organizationId" = $1 AND c."membershipId" = $3
          AND c."lessonId" IN (SELECT id FROM course_lessons)) AS completions,
      (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM "QuizAttempt" a
        JOIN "Quiz" q ON q.id = a."quizId" AND q."organizationId" = a."organizationId"
        WHERE a."organizationId" = $1 AND a."membershipId" = $3
          AND q."lessonId" IN (SELECT id FROM course_lessons)) AS attempts,
      (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id) FROM "TaskSubmission" s
        WHERE s."organizationId" = $1 AND s."membershipId" = $3
          AND s."lessonId" IN (SELECT id FROM course_lessons)) AS submissions,
      (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM "CourseAward" a
        WHERE a."organizationId" = $1 AND a."courseId" = $2 AND a."membershipId" = $3) AS awards
  `, [organizationId, courseId, membershipId]);
  return rows[0];
}

test("an enrolled learner earns a private certificate and controls colleague access", async ({ page, browser, baseURL, e2e }) => {
  test.setTimeout(140_000);
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const ids = [crypto.randomUUID(), crypto.randomUUID()] as const;
  const contexts: BrowserContext[] = [];
  let courseId: string | undefined;
  let verified = false;
  try {
    const { rows } = await db.query<{ name: string }>("SELECT current_database() AS name");
    assertCurrentDatabase(rows[0]?.name ?? "");
    verified = true;
    const colleague = await seedColleague(db, e2e.organizationA.id, ids[0], "Voorbeeldcollega");
    const outsider = await seedColleague(db, e2e.organizationB.id, ids[1], "Andere deelnemer");

    await login(page, e2e.users.adminA);
    const title = `LMS-121 ${crypto.randomUUID().slice(0, 8)}`;
    ({ courseId } = await createCourse(page, title));
    const courseApi = `/api/organizations/courses/${courseId}`;
    expect((await apiRequest(page, `${courseApi}/award`, "PUT", { awardKind: "CERTIFICATE" })).status).toBe(200);
    await addModule(page, "Leertraject");
    const theoryId = await addLesson(page, "Leertraject", "Theorie");
    await saveLessonText(page, "Theorie", "Lees het materiaal.");
    const quizId = await addLesson(page, "Leertraject", "Eindtoets", "QUIZ");
    expect((await apiRequest(page, `${courseApi}/quizzes/${quizId}`, "PUT", {
      questions: [{ prompt: "Kies ja.", options: ["Ja", "Nee"], correctIndex: 0 }], minimumScore: 100,
    })).status).toBe(200);
    await addModule(page, "In de praktijk");
    const taskId = await addLesson(page, "In de praktijk", "Toepassing", "TASK");
    await lessonCard(page, "Toepassing").getByRole("button", { name: "Inhoud bewerken" }).click();
    await page.getByRole("textbox", { name: "Taakinstructies" }).fill("Geef een toepassing.");
    await page.getByRole("button", { name: "Lesinhoud opslaan" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Lesinhoud opgeslagen" })).toBeVisible();
    expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);
    expect((await apiRequest(page, `${courseApi}/catalog`, "PUT", { catalogListed: true })).status).toBe(200);
    expect((await apiRequest(page, `${courseApi}/award`, "PUT", { awardKind: "BADGE" })).status).toBe(409);

    const learnerContext = await browser.newContext({ baseURL });
    contexts.push(learnerContext);
    const learner = await learnerContext.newPage();
    await login(learner, e2e.users.memberA);
    await learner.getByRole("navigation", { name: "Leeromgeving" }).getByRole("link", { name: "Catalogus", exact: true }).click();
    const entry = learner.getByRole("listitem").filter({ has: learner.getByRole("heading", { name: title }) });
    await entry.getByRole("button", { name: "Start cursus" }).click();
    const coursePath = `/learn/courses/${courseId}`;
    await expect(learner).toHaveURL(new RegExp(`${coursePath}$`));
    const myCourses = learner.getByRole("navigation", { name: "Leeromgeving" })
      .getByRole("link", { name: /Mijn cursussen/ });
    await myCourses.click();
    await learner.getByRole("link", { name: /Begin met leren/ }).click();
    await expect(learner).toHaveURL(`/learn/courses/${courseId}#lesson-${theoryId}`);
    await expect(learner.locator(`#lesson-${theoryId}`)).toBeInViewport();
    await learner.getByRole("button", { name: "Markeer als afgerond" }).press("Enter");
    await expect(learner.getByRole("status").filter({ hasText: "Les afgerond" })).toBeFocused();
    await expect(learner.getByText("1 van 3 lessen afgerond")).toBeVisible();

    await myCourses.click();
    await expect(entry.getByText("Eindtoets", { exact: true })).toBeVisible();
    await learner.getByRole("link", { name: /Verder leren/ }).click();
    await expect(learner).toHaveURL(`${coursePath}/quizzes/${quizId}`);
    const submitQuiz = learner.getByRole("button", { name: "Quiz indienen" });
    await learner.getByRole("radio", { name: "Nee" }).check();
    await submitQuiz.click();
    await expect(learner.getByText("Nog niet geslaagd · Slaaggrens 100%")).toBeVisible();
    await learner.getByRole("button", { name: "Opnieuw proberen" }).click();
    await learner.getByRole("radio", { name: "Ja" }).check();
    await submitQuiz.click();
    await expect(learner.getByText("Geslaagd · Slaaggrens 100%", { exact: true })).toBeVisible();

    await myCourses.click();
    await learner.getByRole("link", { name: /Verder leren/ }).click();
    await expect(learner).toHaveURL(`${coursePath}/tasks/${taskId}`);
    await learner.getByRole("textbox", { name: "Jouw antwoord" }).fill("Mijn praktische toepassing.");
    await learner.getByRole("button", { name: "Taak indienen" }).click();
    await expect(learner.getByRole("heading", { name: "Wacht op beoordeling" })).toBeVisible();

    await myCourses.click();
    await expect(entry.getByText("Wacht op beoordeling", { exact: true })).toBeVisible();
    await learner.getByRole("link", { name: /Bekijk inzending/ }).click();
    await expect(learner).toHaveURL(`${coursePath}/tasks/${taskId}`);
    await learner.getByRole("link", { name: "Profiel", exact: true }).click();
    const certificate = learner.getByRole("article", { name: title });
    await expect(certificate).toHaveCount(0);
    await page.goto(`/admin/courses/${courseId}/tasks/${taskId}`);
    await page.getByRole("button", { name: "Goedkeuren" }).click();
    await expect(page.getByText("Goedgekeurd", { exact: true })).toBeVisible();

    await myCourses.click();
    await learner.getByRole("link", { name: /Bekijk je certificaat/ }).click();
    await expect(certificate.getByText("Privé", { exact: true })).toBeVisible();
    await expect(certificate.getByText(/Certificaat/)).toBeVisible();
    await expect(certificate.locator(".learner-award-mark")).toHaveText("LMS");
    await expect(certificate.locator(".learner-award-recipient")).toHaveText("MEMBER");
    await learner.getByLabel("Kies een foto").setInputFiles({
      name: "photo.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=", "base64"),
    });
    await learner.getByRole("button", { name: "Foto opslaan" }).click();
    await expect(learner.getByText("Profielfoto opgeslagen.")).toBeVisible();
    const { rows: awards } = await db.query<{ id: string; membershipId: string }>(
      'SELECT id, "membershipId" FROM "CourseAward" WHERE "organizationId" = $1 AND "courseId" = $2',
      [e2e.organizationA.id, courseId],
    );
    expect(awards).toHaveLength(1);
    const award = awards[0]!;
    await expect(learner).toHaveURL(`/learn/profile#award-${award.id}`);
    const sharedPath = `/learn/profiles/${award.membershipId}`;

    const colleagueContext = await browser.newContext({ baseURL });
    contexts.push(colleagueContext);
    const peer = await colleagueContext.newPage();
    await login(peer, colleague);
    expect((await peer.goto(sharedPath))?.status()).toBe(404);
    expect((await apiRequest(peer, `/api/learn/profile/awards/${award.id}`, "PUT", { sharedWithColleagues: true })).status).toBe(404);

    await certificate.getByRole("button", { name: "Delen met collega’s" }).click();
    await expect(certificate.getByText("Zichtbaar voor collega’s")).toBeVisible();
    await peer.goto("/learn/profile");
    await peer.getByRole("link", { name: "Bekijk het scorebord" }).click();
    await expect(peer.getByRole("table", { name: "Certificaten" }).getByText(title)).toBeVisible();
    const colleagueLink = peer.getByRole("link", { name: "MEMBER", exact: true });
    const profileLinkColor = await peer.getByRole("link", { name: "Profiel", exact: true })
      .evaluate((link) => getComputedStyle(link).color);
    await expect(colleagueLink).toHaveCSS("color", profileLinkColor);
    await colleagueLink.press("Enter");
    await expect(peer).toHaveURL(new RegExp(`${sharedPath}$`));
    await expect(peer.getByRole("article", { name: title })).toBeVisible();
    const photo = peer.getByRole("article", { name: title }).locator("img.learner-avatar");
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const photoPath = await photo.getAttribute("src");
    expect(photoPath).toBeTruthy();
    await expect(peer.getByText(/Bewijsnummer/)).toHaveCount(0);

    const outsideContext = await browser.newContext({ baseURL });
    contexts.push(outsideContext);
    const outside = await outsideContext.newPage();
    await login(outside, outsider);
    expect((await outside.goto(sharedPath))?.status()).toBe(404);
    expect((await outside.request.get(photoPath!)).status()).toBe(404);
    expect((await apiRequest(outside, `/api/learn/profile/awards/${award.id}`, "PUT", { sharedWithColleagues: false })).status).toBe(404);

    await certificate.getByRole("button", { name: "Delen uitschakelen" }).click();
    await expect(certificate.getByText("Privé", { exact: true })).toBeVisible();
    expect((await peer.reload())?.status()).toBe(404);
    expect((await peer.request.get(photoPath!)).status()).toBe(404);
    await learner.getByRole("button", { name: "Foto verwijderen" }).click();
    await expect(learner.getByText("Profielfoto verwijderd.")).toBeVisible();
    await peer.goto("/learn/leaderboard");
    await expect(peer.getByRole("link", { name: "MEMBER", exact: true })).toHaveCount(0);
    await expect(peer.getByText("Er zijn nog geen certificaten gedeeld.")).toBeVisible();

    const history = await courseHistory(db, e2e.organizationA.id, courseId, award.membershipId);
    expect(history).toMatchObject({
      enrollments: [expect.objectContaining({ courseId })],
      completions: [expect.objectContaining({ lessonId: theoryId })],
      attempts: expect.arrayContaining([expect.objectContaining({ score: 0 }), expect.objectContaining({ score: 1 })]),
      submissions: [expect.objectContaining({ status: "APPROVED", lessonId: taskId })],
      awards: [expect.objectContaining({ id: award.id, sharedWithColleagues: false })],
    });

    await test.step("Offline houden, beschrijving aanpassen en met dezelfde leerhistoriek herpubliceren", async () => {
      expect((await apiRequest(page, `${courseApi}/publish`, "DELETE", {})).status).toBe(200);
      const offlinePathChecks = [coursePath, `${coursePath}/quizzes/${quizId}`, `${coursePath}/tasks/${taskId}`];
      for (const path of offlinePathChecks) {
        expect((await learner.goto(path))?.status()).toBe(404);
      }
      await learner.goto("/learn/catalog");
      await expect(entry).toHaveCount(0);
      await learner.goto("/learn/profile");
      await expect(certificate).toHaveCount(1);
      expect((await page.goto(`/admin/reports/${courseId}`))?.status()).toBe(404);
      expect(await courseHistory(db, e2e.organizationA.id, courseId!, award.membershipId)).toEqual(history);

      const description = "Bijgewerkte beschrijving zonder aanpassing van de leerinhoud.";
      expect((await apiRequest(page, courseApi, "PATCH", { description })).status).toBe(200);
      expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);
      await learner.goto("/learn/catalog");
      await expect(entry).toContainText(description);
      await learner.goto(coursePath);
      await expect(learner.getByText("3 van 3 lessen afgerond")).toBeVisible();
      await learner.goto(`${coursePath}/tasks/${taskId}`);
      await expect(learner.getByRole("heading", { name: "Goedgekeurd" })).toBeVisible();
      await page.goto(`/admin/reports/${courseId}`);
      const learnerRow = page.getByRole("row").filter({ hasText: e2e.users.memberA.email });
      await expect(learnerRow).toContainText("Afgerond");
      await expect(learnerRow).toContainText("Eindtoets · 1 van 1 · Geslaagd");
      expect(await courseHistory(db, e2e.organizationA.id, courseId!, award.membershipId)).toEqual(history);
    });
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    try {
      if (verified) {
        if (courseId) await db.query('DELETE FROM "Course" WHERE id = $1 AND "organizationId" = $2', [courseId, e2e.organizationA.id]);
        await db.query('DELETE FROM "User" WHERE id = ANY($1::uuid[])', [ids]);
      }
    } finally {
      await db.end();
    }
  }
});

test("the leaderboard ranks only shared awards within the organization", async ({ page, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const org = e2e.organizationA.id;
  const courses: string[] = [];
  const users: string[] = [];
  let verified = false;

  async function seedAwards(organizationId: string, name: string, active: boolean, awards: Array<[string, "BADGE" | "CERTIFICATE", boolean]>) {
    const user = crypto.randomUUID();
    await seedColleague(db, organizationId, user, name);
    users.push(user);
    const { rows: [member] } = await db.query<{ id: string }>(
      'UPDATE "OrganizationMembership" SET active = $1 WHERE "userId" = $2 RETURNING id', [active, user],
    );
    for (const [title, kind, shared] of awards) {
      const course = crypto.randomUUID();
      await db.query('INSERT INTO "Course" (id, "organizationId", title, "updatedAt") VALUES ($1, $2, $3, now())', [course, organizationId, title]);
      courses.push(course);
      await db.query(`
        INSERT INTO "CourseAward" (id, "organizationId", "courseId", "membershipId", kind,
          "courseTitle", "organizationName", "recipientName", "sharedWithColleagues")
        VALUES ($1, $2, $3, $4, $5, $6, 'Demo', $7, $8)
      `, [crypto.randomUUID(), organizationId, course, member.id, kind, title, name, shared]);
    }
  }

  try {
    const { rows: [database] } = await db.query<{ name: string }>("SELECT current_database() AS name");
    assertCurrentDatabase(database.name);
    verified = true;
    await seedAwards(org, "Adam", true, [["Cursus Alpha", "BADGE", true], ["Cursus Beta", "BADGE", true], ["Cursus Privé", "CERTIFICATE", false]]);
    await seedAwards(org, "Bo", true, [["Cursus Gamma", "BADGE", true], ["Cursus Delta", "BADGE", true]]);
    await seedAwards(org, "Cleo", true, [["Cursus Sigma", "BADGE", true], ["Cursus Diploma", "CERTIFICATE", true]]);
    await seedAwards(org, "Inactieve collega", false, [["Cursus Inactief", "CERTIFICATE", true]]);
    await seedAwards(e2e.organizationB.id, "Andere organisatie", true, [["Cursus Extern", "BADGE", true]]);

    await login(page, e2e.users.memberA);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("navigation", { name: "Leeromgeving" }).getByRole("link", { name: "Scorebord" }).click();
    const badges = page.getByRole("table", { name: "Badges", exact: true });
    const certificates = page.getByRole("table", { name: "Certificaten", exact: true });
    await expect(badges.locator(".ranking-place")).toHaveText(["1", "1", "3"]);
    await expect(badges.locator(".ranking-count")).toHaveText(["2", "2", "1"]);
    await expect(badges.getByRole("link")).toHaveText(["Adam", "Bo", "Cleo"]);
    await expect(badges.getByText("Cursus Alpha")).toBeVisible();
    await expect(certificates.getByRole("link")).toHaveText(["Cleo"]);
    await expect(certificates.getByText("Cursus Diploma")).toBeVisible();
    await expect(page.getByText(/Cursus (Privé|Inactief|Extern)/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  } finally {
    if (verified) {
      await db.query('DELETE FROM "Course" WHERE id = ANY($1::uuid[])', [courses]);
      await db.query('DELETE FROM "User" WHERE id = ANY($1::uuid[])', [users]);
    }
    await db.end();
  }
});
