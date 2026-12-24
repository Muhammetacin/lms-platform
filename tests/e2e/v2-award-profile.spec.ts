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

test("an enrolled learner earns a certificate that appears automatically within the organization", async ({ page, browser, baseURL, e2e }) => {
  test.setTimeout(140_000);
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()] as const;
  const classId = crypto.randomUUID();
  const contexts: BrowserContext[] = [];
  let courseId: string | undefined;
  let verified = false;
  try {
    const { rows } = await db.query<{ name: string }>("SELECT current_database() AS name");
    assertCurrentDatabase(rows[0]?.name ?? "");
    verified = true;
    const colleague = await seedColleague(db, e2e.organizationA.id, ids[0], "Voorbeeldcollega");
    const outsider = await seedColleague(db, e2e.organizationB.id, ids[1], "Andere deelnemer");
    const learnerAccount = await seedColleague(db, e2e.organizationA.id, ids[2], "Voorbeelddeelnemer");
    // v1.4.10: the leaderboard shows the own class only, so the colleague and the participant share a class.
    await db.query('INSERT INTO "Team" (id, "organizationId", name, "updatedAt") VALUES ($1, $2, $3, now())', [classId, e2e.organizationA.id, `Klas ${classId.slice(0, 8)}`]);
    await db.query(`
      INSERT INTO "TeamMembership" (id, "organizationId", "teamId", "membershipId")
      SELECT gen_random_uuid(), m."organizationId", $1, m.id FROM "OrganizationMembership" m WHERE m."organizationId" = $2 AND m."userId" = ANY($3::uuid[])
    `, [classId, e2e.organizationA.id, [ids[0], ids[2]]]);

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
    await login(learner, learnerAccount);
    await learner.getByRole("navigation", { name: "Leeromgeving" }).getByRole("link", { name: "Catalogus", exact: true }).click();
    const entry = learner.getByRole("listitem").filter({ has: learner.getByRole("heading", { name: title }) });
    await entry.getByRole("button", { name: "Inschrijven" }).click();
    const coursePath = `/learn/courses/${courseId}`;
    await expect(learner).toHaveURL(new RegExp(`${coursePath}$`));
    const myCourses = learner.getByRole("navigation", { name: "Leeromgeving" })
      .getByRole("link", { name: /Mijn cursussen/ });
    await myCourses.click();
    await learner.getByRole("link", { name: /Begin met leren/ }).click();
    // v1.4.11 (#210): the next lesson opens on its own lesson screen; finishing it goes on to the quiz.
    await expect(learner).toHaveURL(`/learn/courses/${courseId}/lessons/${theoryId}`);
    await learner.getByRole("button", { name: "Les afronden en verder" }).press("Enter");
    await expect(learner).toHaveURL(`${coursePath}/quizzes/${quizId}`);

    await myCourses.click();
    await expect(entry.getByText("Eindtoets", { exact: true })).toBeVisible();
    await learner.getByRole("link", { name: /Verder leren/ }).click();
    await expect(learner).toHaveURL(`${coursePath}/quizzes/${quizId}`);
    const submitQuiz = learner.getByRole("button", { name: "Quiz indienen" });
    await learner.getByRole("button", { name: "Start de quiz" }).click();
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
    await expect(certificate.locator(".learner-award-mark")).toHaveText("Certificaat");
    await expect(certificate.locator(".learner-award-mark")).toHaveAttribute("data-kind", "CERTIFICATE");
    await expect(certificate.getByRole("button")).toHaveCount(0);
    // The only quiz was passed with 100%, so the certificate reaches gold.
    await expect(certificate.locator(".learner-award-tier")).toHaveText("Goud");
    const trophies = learner.getByRole("region", { name: "Trofeeën", exact: true });
    await expect(trophies.getByRole("article", { name: "Gediplomeerd" })).toHaveAttribute("data-earned", "true");
    await expect(trophies.getByRole("article", { name: "Herkansing" })).toHaveAttribute("data-earned", "true");
    await expect(trophies.getByRole("article", { name: "Boekenwurm" })).not.toHaveAttribute("data-earned");
    await expect(trophies.getByText("6 van 18 behaald (33%)")).toBeVisible();
    await expect(learner.getByRole("heading", { name: /Gedeelde prestaties van collega/ })).toHaveCount(0);
    await expect(learner.getByLabel("Naam", { exact: true })).toBeDisabled();
    await expect(learner.getByLabel("E-mailadres")).toHaveText(learnerAccount.email);
    await expect(learner.getByLabel("E-mailadres")).toBeDisabled();
    await learner.setViewportSize({ width: 375, height: 812 });
    expect(await learner.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const photoButton = learner.getByRole("button", { name: "Profielfoto", exact: true });
    const photoDialog = learner.getByRole("dialog", { name: "Profielfoto" });
    await expect(learner.getByRole("button", { name: "Foto opslaan" })).toHaveCount(0);
    await photoButton.press("Enter");
    await expect(photoDialog).toBeVisible();
    await learner.keyboard.press("Escape");
    await expect(photoDialog).toHaveCount(0);
    await expect(photoButton).toBeFocused();
    await photoButton.click();
    await expect(photoDialog.getByRole("button", { name: "Foto opslaan" })).toBeDisabled();
    await photoDialog.getByLabel("Kies een foto").setInputFiles({
      name: "photo.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=", "base64"),
    });
    await photoDialog.getByRole("button", { name: "Foto opslaan" }).click();
    await expect(photoDialog.getByRole("status")).toHaveText("Profielfoto opgeslagen.");
    const ownPhoto = learner.locator(".learner-photo-summary > img");
    await expect.poll(() => ownPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const photoPath = (await ownPhoto.getAttribute("src"))!;
    await learner.keyboard.press("Escape");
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
    await peer.getByRole("link", { name: "Scorebord", exact: true }).click();
    // v1.4.16 (#213): the top three stand on the podium; "Altijd" counts every XP (Dat ben ik has no date for "Deze week").
    await peer.getByRole("navigation", { name: "Periode" }).getByRole("link", { name: "Altijd" }).click();
    await expect(peer).toHaveURL(/periode=all$/);
    const peerPodium = peer.getByRole("list", { name: "Podium" });
    const participant = peer.getByRole("link", { name: "Voorbeelddeelnemer", exact: true });
    const colleagueLink = peerPodium.getByRole("link", { name: "Voorbeelddeelnemer", exact: true });
    const participantPlace = peerPodium.getByRole("listitem").filter({ has: participant });
    // Theory lesson (10) + best quiz attempt 1 × 2 (2) + approved task (20) + certificate (100) = 132, plus trophies:
    // Eerste stap, Quizstarter, Aan de slag, Eerste badge, Dat ben ik (5 × 15) + Gediplomeerd, Herkansing (2 × 40) = 287.
    await expect(participantPlace.locator(".ranking-podium-xp")).toHaveText("287 XP");
    await colleagueLink.press("Enter");
    await expect(peer).toHaveURL(new RegExp(`${sharedPath}$`));
    // LMS-186 (#265): rewards stay hidden until the learner shares them.
    await expect(peer.getByText("toont trofeeën, badges en certificaten niet aan de klas")).toBeVisible();
    await expect(peer.getByRole("article", { name: title })).toHaveCount(0);
    const shareRewards = learner.getByRole("switch", { name: "Mijn beloningen tonen aan mijn klas" });
    await expect(shareRewards).toHaveAttribute("aria-checked", "false");
    await shareRewards.click();
    await expect(shareRewards).toHaveAttribute("aria-checked", "true");
    await peer.reload();
    await expect(peer.getByRole("article", { name: title })).toBeVisible();
    await expect(peer.getByText(/Bewijsnummer/)).toHaveCount(0);
    await expect(peer.getByLabel("E-mailadres")).toHaveCount(0);
    expect((await peer.request.get(photoPath)).status()).toBe(404);

    const outsideContext = await browser.newContext({ baseURL });
    contexts.push(outsideContext);
    const outside = await outsideContext.newPage();
    await login(outside, outsider);
    expect((await outside.goto(sharedPath))?.status()).toBe(404);
    expect((await outside.request.get(photoPath)).status()).toBe(404);

    await photoButton.click();
    await photoDialog.getByRole("button", { name: "Foto verwijderen" }).click();
    await expect(photoDialog.getByRole("status")).toHaveText("Profielfoto verwijderd.");
    await expect(ownPhoto).toHaveCount(0);
    expect((await learner.request.get(photoPath)).status()).toBe(404);
    await learner.keyboard.press("Escape");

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
      await expect(learner.getByText("3 van 3 lessen af", { exact: true })).toBeVisible();
      await learner.goto(`${coursePath}/tasks/${taskId}`);
      await expect(learner.getByRole("heading", { name: "Goedgekeurd" })).toBeVisible();
      await page.goto(`/admin/reports/${courseId}`);
      const learnerRow = page.getByRole("row").filter({ hasText: learnerAccount.email });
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
        await db.query('DELETE FROM "Team" WHERE id = $1 AND "organizationId" = $2', [classId, e2e.organizationA.id]);
      }
    } finally {
      await db.end();
    }
  }
});

test("the leaderboard ranks XP from badges and certificates within the own class", async ({ page, e2e }) => {
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  const org = crypto.randomUUID();
  const viewerId = crypto.randomUUID();
  const courses: string[] = [];
  const users: string[] = [viewerId];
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
    await db.query('INSERT INTO "Organization" (id, name, slug, "updatedAt") VALUES ($1, $2, $3, now())', [org, "Scorebord test", org]);
    const viewer = await seedColleague(db, org, viewerId, "Scorebord deelnemer");
    await seedAwards(org, "Adam", true, [["Cursus Alpha", "BADGE", true], ["Cursus Beta", "BADGE", true], ["Cursus Privé", "CERTIFICATE", false]]);
    await seedAwards(org, "Bo", true, [["Cursus Gamma", "BADGE", true], ["Cursus Delta", "BADGE", true]]);
    await seedAwards(org, "Cleo", true, [["Cursus Sigma", "BADGE", true], ["Cursus Diploma", "CERTIFICATE", true]]);
    await seedAwards(org, "Inactieve collega", false, [["Cursus Inactief", "CERTIFICATE", true]]);
    await seedAwards(e2e.organizationB.id, "Andere school", true, [["Cursus Extern", "BADGE", true]]);
    // v1.4.10: only the learner's own class counts; a learner of the same school in another class stays out.
    await seedAwards(org, "Andere klas", true, [["Cursus Elders", "CERTIFICATE", true]]);
    const team = crypto.randomUUID();
    await db.query('INSERT INTO "Team" (id, "organizationId", name, "updatedAt") VALUES ($1, $2, $3, now())', [team, org, "Groep 5"]);
    await db.query(`
      INSERT INTO "TeamMembership" (id, "organizationId", "teamId", "membershipId")
      SELECT gen_random_uuid(), m."organizationId", $1, m.id FROM "OrganizationMembership" m
      JOIN "User" u ON u.id = m."userId"
      WHERE m."organizationId" = $2 AND coalesce(m."employeeName", u.name) <> 'Andere klas'
    `, [team, org]);

    await login(page, viewer);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Menu openen" }).click();
    await page.getByRole("navigation", { name: "Leeromgeving" }).getByRole("link", { name: "Scorebord" }).click();
    // v1.4.16 (#213): "Deze week" is the default; the top three stand on the podium (gold in the middle on screen).
    const podium = page.getByRole("list", { name: "Podium" });
    const periods = page.getByRole("navigation", { name: "Periode" });
    await expect(periods.getByRole("link", { name: "Deze week" })).toHaveAttribute("aria-current", "page");
    await expect(podium.getByRole("link")).toHaveText(["Adam", "Cleo", "Bo"]);
    for (const [name, xp] of [
      // Awards plus the trophies Eerste badge (15) and, with a certificate, Gediplomeerd (40), all earned this week.
      ["Adam", "255 XP"],
      ["Cleo", "205 XP"],
      ["Bo", "115 XP"],
    ] as const) {
      await expect(podium.getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) }).locator(".ranking-podium-xp")).toHaveText(xp);
    }
    // Places 4-10 go in the table; with three classmates there is none.
    await expect(page.getByRole("table")).toHaveCount(0);
    await expect(page.getByText("Je hebt deze week nog geen XP verdiend.")).toBeVisible();
    await expect(page.getByText(/Inactieve collega|Andere organisatie|Andere klas/)).toHaveCount(0);
    await expect(page.getByText("Groep 5", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Jouw week" })).toContainText("0 XP deze week");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await periods.getByRole("link", { name: "Altijd" }).click();
    await expect(page).toHaveURL(/\/learn\/leaderboard\?periode=all$/);
    await expect(periods.getByRole("link", { name: "Altijd" })).toHaveAttribute("aria-current", "page");
    await expect(podium.getByRole("link")).toHaveText(["Adam", "Cleo", "Bo"]);
    await expect(page.getByText("Je hebt nog geen XP verdiend.")).toBeVisible();
    await page.context().addCookies([{ name: "lms-interface-language", value: "tr", url: new URL("/", page.url()).href }]);
    await page.reload();
    await expect(page.getByRole("list", { name: "Kürsü" }).getByRole("link")).toHaveText(["Adam", "Cleo", "Bo"]);
    await expect(page.getByRole("navigation", { name: "Dönem" }).getByRole("link", { name: "Tüm zamanlar" })).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  } finally {
    if (verified) {
      await db.query('DELETE FROM "Course" WHERE id = ANY($1::uuid[])', [courses]);
      await db.query('DELETE FROM "User" WHERE id = ANY($1::uuid[])', [users]);
      await db.query('DELETE FROM "Organization" WHERE id = $1', [org]);
    }
    await db.end();
  }
});
