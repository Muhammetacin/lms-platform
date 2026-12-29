import { expect, test } from "./support/fixtures.ts";
import { addLesson, addModule, apiRequest, assertNoHorizontalOverflow, chooseOption, createCourse, login } from "./support/flows.ts";

test("the course award selector stops showing a pending save when the request completes", async ({ page, e2e }) => {
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, `Cursusbewijs ${crypto.randomUUID().slice(0, 8)}`);
  await page.getByRole("tab", { name: "Instellingen" }).click();
  const save = page.getByRole("button", { name: "Cursusbewijs opslaan" });
  const picker = page.getByRole("combobox", { name: "Bewijs bij afronding" });
  await expect(save).toHaveCSS("cursor", "default");
  await picker.press("Enter");
  const options = page.getByRole("listbox", { name: "Bewijs bij afronding" });
  await expect(options.getByRole("option")).toHaveCount(3);
  await picker.press("End");
  await picker.press("Enter");
  await expect(picker).toHaveText("Certificaat");

  const { promise: waitForRelease, resolve: release } = Promise.withResolvers<void>();
  await page.route(`**/courses/${courseId}/award`, async (route) => {
    await waitForRelease;
    await route.continue();
  }, { times: 1 });
  try {
    await save.click();
    await expect(page.getByRole("button", { name: "Opslaan…" })).toHaveCSS("cursor", "wait");
    await expect(picker).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.getByText("Cursusbewijs opgeslagen.", { exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(save).toHaveCSS("cursor", "default");
  await expect(picker).toBeEnabled();
  await page.reload();
  await expect(picker).toHaveText("Certificaat");

  await page.route(`**/courses/${courseId}/award`, (route) => route.abort(), { times: 1 });
  await picker.click();
  await options.getByRole("option", { name: "Geen bewijs" }).click();
  await save.click();
  await expect(page.getByText("De server is niet bereikbaar. Probeer opnieuw.")).toBeVisible();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText("Cursusbewijs opgeslagen.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(picker).toHaveText("Geen bewijs");
});

test("an administrator publishes a quiz and an assigned learner can score and retry", async ({ page, browser, baseURL, e2e }) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const title = `LMS-104 course ${suffix}`;
  const quizTitle = `Quiz ${suffix}`;
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, title);
  const courseApi = `/api/organizations/courses/${courseId}`;
  await page.getByRole("tab", { name: "Instellingen" }).click();
  await page.getByRole("combobox", { name: "Bewijs bij afronding" }).click();
  await page.getByRole("listbox", { name: "Bewijs bij afronding" }).getByRole("option", { name: "Badge" }).click();
  await page.getByRole("button", { name: "Cursusbewijs opslaan" }).click();
  await expect(page.getByText("Cursusbewijs opgeslagen.", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Inhoud" }).click();
  await addModule(page, "Quiz module");
  await addLesson(page, "Quiz module", quizTitle, "QUIZ");
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(409);
  await page.getByRole("link", { name: "Quiz bewerken" }).click();
  await expect(page.getByRole("heading", { name: quizTitle, level: 1 })).toBeVisible();
  const authorPath = new URL(page.url()).pathname;
  const lessonId = authorPath.split("/").at(-1)!;
  const save = page.getByRole("button", { name: "Quiz opslaan" });
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "Vul elke vraag" })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await assertNoHorizontalOverflow(page);

  const first = page.getByRole("group", { name: "Vraag 1" });
  await first.getByLabel("Vraagtekst").fill("Wat is twee plus twee?");
  await first.getByLabel("Optie 1").fill("Drie");
  await first.getByLabel("Optie 2").fill("Vier");
  await first.getByRole("radio", { name: "Juist antwoord 2" }).check();
  await page.getByRole("button", { name: "Vraag toevoegen" }).click();
  const second = page.getByRole("group", { name: "Vraag 2" });
  await second.getByLabel("Vraagtekst").fill("Kies het bevestigende antwoord.");
  await second.getByLabel("Optie 1").fill("Ja");
  await second.getByLabel("Optie 2").fill("Nee");
  await second.getByRole("radio", { name: "Juist antwoord 1" }).check();
  await page.getByLabel("Slaaggrens (%)").fill("75");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Quiz opgeslagen." })).toBeVisible();
  await page.reload();
  await expect(first.getByLabel("Vraagtekst")).toHaveValue("Wat is twee plus twee?");
  await expect(page.getByLabel("Slaaggrens (%)")).toHaveValue("75");
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);
  await page.reload();
  await expect(page.getByText(/Gepubliceerde quiz/)).toBeVisible();
  await expect(save).toHaveCount(0);
  expect((await apiRequest(page, `${courseApi}/quizzes/${lessonId}`, "PUT", {
    questions: [{ prompt: "Replacement", options: ["One", "Two"], correctIndex: 0 }],
  })).status).toBe(409);

  const employees = (await apiRequest(page, "/api/organizations/employees", "GET")).body as {
    employees: Array<{ id: string; email: string }>;
  };
  const member = employees.employees.find(({ email }) => email === e2e.users.memberA.email);
  expect(member).toBeDefined();
  const target = { type: "member", targetId: member!.id };
  const quizPath = `/learn/courses/${courseId}/quizzes/${lessonId}`;
  const attemptPath = `/api${quizPath}/attempts`;
  const learnerContext = await browser.newContext({ baseURL });
  try {
    const learnerPage = await learnerContext.newPage();
    await login(learnerPage, e2e.users.memberA);
    expect((await learnerPage.goto(quizPath))?.status()).toBe(404);
    expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", target)).status).toBe(200);
    await learnerPage.goto("/learn");
    await learnerPage.getByRole("link", { name: title, exact: true }).click();
    await learnerPage.getByRole("link", { name: quizTitle, exact: true }).click();
    await expect(learnerPage.getByRole("heading", { name: quizTitle, level: 1 })).toBeVisible();
    expect(await learnerPage.content()).not.toContain("correctIndex");

    // v1.4.14 (#211): a start screen, then one question per screen.
    await expect(learnerPage.getByText("2 vragen", { exact: true })).toBeVisible();
    await learnerPage.getByRole("button", { name: "Start de quiz" }).click();
    await expect(learnerPage.getByRole("heading", { name: "Vraag 1 van 2" })).toBeFocused();
    const nextQuestion = learnerPage.getByRole("button", { name: "Volgende vraag" });
    await nextQuestion.click();
    await expect(learnerPage.getByRole("alert").filter({ hasText: "Kies eerst een antwoord" })).toBeVisible();
    const submit = learnerPage.getByRole("button", { name: "Quiz indienen" });
    await learnerPage.getByRole("radio", { name: "Vier", exact: true }).check();
    await nextQuestion.click();
    await expect(learnerPage.getByRole("heading", { name: "Vraag 2 van 2" })).toBeVisible();
    await learnerPage.getByRole("radio", { name: "Nee", exact: true }).check();
    // LMS-188 (#267): a refresh or a lost connection does not wipe the answers.
    await learnerPage.reload();
    await expect(learnerPage.getByText("Je antwoorden waren bewaard.")).toBeVisible();
    await expect(learnerPage.getByRole("heading", { name: "Vraag 2 van 2" })).toBeVisible();
    await expect(learnerPage.getByRole("radio", { name: "Nee", exact: true })).toBeChecked();
    await learnerContext.setOffline(true);
    await submit.click();
    await expect(learnerPage.getByRole("alert").filter({ hasText: "Je antwoorden blijven bewaard" })).toBeVisible();
    await learnerContext.setOffline(false);
    await submit.click();
    await expect(learnerPage.getByRole("status").filter({ hasText: "1 van 2 punten" })).toBeVisible();
    await expect(learnerPage.getByText("Nog niet geslaagd · Slaaggrens 75%")).toBeVisible();
    await page.goto(`/admin/reports/${courseId}`);
    await expect(page.getByText("0 van 1 les afgerond", { exact: true })).toBeVisible();
    await learnerPage.reload();
    await expect(learnerPage.getByRole("status").filter({ hasText: "1 van 2 punten" })).toBeVisible();
    // REGELS 5.4: with attempts left the overview shows right or wrong, never the right answer.
    await learnerPage.getByRole("button", { name: "Antwoorden bekijken" }).click();
    const overview = learnerPage.getByRole("region", { name: "Jouw antwoorden" });
    await expect(overview.getByText("Fout", { exact: true })).toHaveCount(1);
    await expect(overview.getByText("Goed", { exact: true })).toHaveCount(1);
    await expect(overview.getByText("Juiste antwoord", { exact: true })).toHaveCount(0);
    await learnerPage.getByRole("button", { name: "Opnieuw proberen" }).click();
    await learnerPage.getByRole("radio", { name: "Vier", exact: true }).check();
    await nextQuestion.click();
    await learnerPage.getByRole("radio", { name: "Ja", exact: true }).check();
    await submit.click();
    await expect(learnerPage.getByRole("status").filter({ hasText: "2 van 2 punten" })).toBeVisible();
    await expect(learnerPage.getByText("Geslaagd · Slaaggrens 75%", { exact: true })).toBeVisible();
    await expect(learnerPage.getByRole("heading", { name: "Goed gedaan!" })).toBeVisible();
    const retry = (await apiRequest(learnerPage, attemptPath, "POST", {
      submissionId: crypto.randomUUID(), selections: [0, 1],
    })).body as { result: unknown; review: Array<Record<string, unknown>> };
    expect(retry.result).toEqual({ score: 0, totalQuestions: 2, passed: true });
    expect(retry.review.map(({ correct }) => correct)).toEqual([false, false]);
    expect(retry.review.some((item) => "correctAnswer" in item)).toBe(false);
    await page.reload();
    await expect(page.getByText("1 van 1 les afgerond", { exact: true })).toBeVisible();
    await learnerPage.goto(`/learn/courses/${courseId}`);
    // v1.4.11 (#210): the reward card on the course page names the badge and when it was earned.
    const reward = learnerPage.getByRole("complementary", { name: "Cursusbadge" });
    await expect(reward).toContainText("Behaald op");


    expect((await apiRequest(page, `${courseApi}/assignments`, "DELETE", target)).status).toBe(200);
    expect((await apiRequest(learnerPage, attemptPath, "POST", {
      submissionId: crypto.randomUUID(), selections: [1, 0],
    })).status).toBe(404);
    expect((await learnerPage.reload())?.status()).toBe(404);
  } finally {
    await learnerContext.close();
    await apiRequest(page, `${courseApi}/assignments`, "DELETE", target);
  }
});

test("a teacher builds a quiz with every question type and checks the open answer", async ({ page, browser, baseURL, e2e }) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const title = `LMS-133 course ${suffix}`;
  const quizTitle = `Vraagtypen ${suffix}`;
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, title);
  const courseApi = `/api/organizations/courses/${courseId}`;
  await addModule(page, "Typen module");
  await addLesson(page, "Typen module", quizTitle, "QUIZ");
  await page.getByRole("link", { name: "Quiz bewerken" }).click();
  await expect(page.getByRole("heading", { name: quizTitle, level: 1 })).toBeVisible();
  const lessonId = new URL(page.url()).pathname.split("/").at(-1)!;
  // Wait until the editor reacts before changing question types.
  await page.getByRole("button", { name: "Quiz opslaan" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Vul elke vraag" })).toBeVisible();

  const first = page.getByRole("group", { name: "Vraag 1" });
  await chooseOption(first.getByLabel("Vraagtype"), "Meerdere juiste antwoorden");
  await first.getByLabel("Vraagtekst").fill("Welke getallen zijn even?");
  await first.getByLabel("Optie 1").fill("2");
  await first.getByLabel("Optie 2").fill("3");
  await first.getByRole("button", { name: "Optie toevoegen" }).click();
  await first.getByLabel("Optie 3").fill("4");
  await first.getByRole("checkbox", { name: "Juist antwoord 1" }).check();
  await first.getByRole("checkbox", { name: "Juist antwoord 3" }).check();
  await page.getByRole("button", { name: "Vraag toevoegen" }).click();
  const second = page.getByRole("group", { name: "Vraag 2" });
  await chooseOption(second.getByLabel("Vraagtype"), "Waar of onwaar");
  await second.getByLabel("Vraagtekst").fill("De zon is een ster.");
  await expect(second.getByLabel("Optie 1")).toHaveValue("Waar");
  await second.getByRole("radio", { name: "Juist antwoord 1" }).check();
  await page.getByRole("button", { name: "Vraag toevoegen" }).click();
  const third = page.getByRole("group", { name: "Vraag 3" });
  await chooseOption(third.getByLabel("Vraagtype"), "Open vraag (nakijken door leraar)");
  await third.getByLabel("Vraagtekst").fill("Waarom hebben planten licht nodig?");
  await third.getByLabel("Voorbeeldantwoord voor de leraar (optioneel)").fill("Voor fotosynthese.");
  await page.getByRole("button", { name: "Quiz opslaan" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Quiz opgeslagen." })).toBeVisible();
  await page.reload();
  await expect(first.getByRole("checkbox", { name: "Juist antwoord 3" })).toBeChecked();
  await expect(third.getByLabel("Voorbeeldantwoord voor de leraar (optioneel)")).toHaveValue("Voor fotosynthese.");
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);

  const employees = (await apiRequest(page, "/api/organizations/employees", "GET")).body as {
    employees: Array<{ id: string; email: string }>;
  };
  const member = employees.employees.find(({ email }) => email === e2e.users.memberA.email)!;
  const target = { type: "member", targetId: member.id };
  expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", target)).status).toBe(200);
  const learnerContext = await browser.newContext({ baseURL });
  try {
    const learnerPage = await learnerContext.newPage();
    await login(learnerPage, e2e.users.memberA);
    await learnerPage.goto(`/learn/courses/${courseId}/quizzes/${lessonId}`);
    expect(await learnerPage.content()).not.toContain("Voor fotosynthese");
    await learnerPage.getByRole("button", { name: "Start de quiz" }).click();
    await learnerPage.getByRole("checkbox", { name: "2", exact: true }).check();
    await learnerPage.getByRole("checkbox", { name: "4", exact: true }).check();
    await learnerPage.getByRole("button", { name: "Volgende vraag" }).click();
    await learnerPage.getByRole("radio", { name: "Waar", exact: true }).check();
    await learnerPage.getByRole("button", { name: "Volgende vraag" }).click();
    await learnerPage.getByLabel("Jouw antwoord").fill("Om suiker te maken.");
    await learnerPage.getByRole("button", { name: "Quiz indienen" }).click();
    await expect(learnerPage.getByRole("status").filter({ hasText: "2 van 3 punten" })).toBeVisible();
    await expect(learnerPage.getByText("Wordt nagekeken")).toBeVisible();

    await page.goto(`/admin/courses/${courseId}/quizzes/${lessonId}`);
    const review = page.getByRole("region", { name: "Open antwoorden nakijken" });
    await expect(review.getByText("Om suiker te maken.")).toBeVisible();
    await expect(review.getByText("Voorbeeldantwoord: Voor fotosynthese.")).toBeVisible();
    await review.getByRole("radio", { name: "Juist", exact: true }).check();
    await review.getByRole("button", { name: "Nakijken opslaan" }).click();
    await expect(review).toHaveCount(0);

    await learnerPage.reload();
    await expect(learnerPage.getByRole("status").filter({ hasText: "3 van 3 punten" })).toBeVisible();
    await expect(learnerPage.getByText("Wordt nagekeken")).toHaveCount(0);
  } finally {
    await learnerContext.close();
    await apiRequest(page, `${courseApi}/assignments`, "DELETE", target);
  }
});

test("a teacher makes a toets with a pass mark and one attempt", async ({ page, browser, baseURL, e2e }) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const title = `LMS-134 course ${suffix}`;
  const testTitle = `Toets ${suffix}`;
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, title);
  const courseApi = `/api/organizations/courses/${courseId}`;
  await addModule(page, "Toets module");
  await addLesson(page, "Toets module", testTitle, "QUIZ");
  await page.getByRole("link", { name: "Quiz bewerken" }).click();
  await expect(page.getByRole("heading", { name: testTitle, level: 1 })).toBeVisible();
  const lessonId = new URL(page.url()).pathname.split("/").at(-1)!;
  const save = page.getByRole("button", { name: "Quiz opslaan" });
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "Vul elke vraag" })).toBeVisible();

  await chooseOption(page.getByLabel("Soort"), "Toets");
  await page.getByLabel("Aantal pogingen").fill("1");
  const first = page.getByRole("group", { name: "Vraag 1" });
  await first.getByLabel("Vraagtekst").fill("Hoeveel is drie keer drie?");
  await first.getByLabel("Optie 1").fill("Negen");
  await first.getByLabel("Optie 2").fill("Zes");
  await first.getByRole("radio", { name: "Juist antwoord 1" }).check();
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "Een toets of examen heeft een slaaggrens nodig." })).toBeVisible();
  await page.getByLabel("Slaaggrens (%)").fill("60");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Quiz opgeslagen." })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Soort")).toHaveText("Toets");
  await expect(page.getByLabel("Aantal pogingen")).toHaveValue("1");
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);
  await page.reload();
  await expect(page.getByText("Soort: Toets")).toBeVisible();

  const employees = (await apiRequest(page, "/api/organizations/employees", "GET")).body as {
    employees: Array<{ id: string; email: string }>;
  };
  const member = employees.employees.find(({ email }) => email === e2e.users.memberA.email)!;
  const target = { type: "member", targetId: member.id };
  expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", target)).status).toBe(200);
  const learnerContext = await browser.newContext({ baseURL });
  try {
    const learnerPage = await learnerContext.newPage();
    await login(learnerPage, e2e.users.memberA);
    const quizPath = `/learn/courses/${courseId}/quizzes/${lessonId}`;
    await learnerPage.goto(quizPath);
    await expect(learnerPage.getByText("Toets", { exact: true })).toBeVisible();
    await expect(learnerPage.getByText(/Poging 1 van 1/)).toBeVisible();
    await expect(learnerPage.getByText("Dit is je laatste poging. Neem rustig de tijd.")).toBeVisible();
    await learnerPage.getByRole("button", { name: "Start de toets" }).click();
    await learnerPage.getByRole("radio", { name: "Zes", exact: true }).check();
    await learnerPage.getByRole("button", { name: "Quiz indienen" }).click();
    await expect(learnerPage.getByRole("status").filter({ hasText: "0 van 1 punten" })).toBeVisible();
    await expect(learnerPage.getByText("Je hebt 1 van 1 pogingen gebruikt.")).toBeVisible();
    await expect(learnerPage.getByRole("button", { name: "Opnieuw proberen" })).toHaveCount(0);
    // REGELS 5.4: without attempts left the right answer is shown.
    await learnerPage.getByRole("button", { name: "Antwoorden bekijken" }).click();
    await expect(learnerPage.getByRole("region", { name: "Jouw antwoorden" }).getByText("Juiste antwoord", { exact: true })).toBeVisible();
    expect((await apiRequest(learnerPage, `/api${quizPath}/attempts`, "POST", {
      submissionId: crypto.randomUUID(), selections: [0],
    })).body).toEqual({ error: "quiz_attempt_limit_reached" });
  } finally {
    await learnerContext.close();
    await apiRequest(page, `${courseApi}/assignments`, "DELETE", target);
  }
});

test("a teacher makes a crossword from words and clues and a learner solves it", async ({ page, browser, baseURL, e2e }) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const title = `LMS-135 course ${suffix}`;
  const puzzleTitle = `Puzzel ${suffix}`;
  await login(page, e2e.users.adminA);
  const { courseId } = await createCourse(page, title);
  const courseApi = `/api/organizations/courses/${courseId}`;
  await addModule(page, "Puzzel module");
  await addLesson(page, "Puzzel module", puzzleTitle, "QUIZ");
  await page.getByRole("link", { name: "Quiz bewerken" }).click();
  await expect(page.getByRole("heading", { name: puzzleTitle, level: 1 })).toBeVisible();
  const lessonId = new URL(page.url()).pathname.split("/").at(-1)!;
  const save = page.getByRole("button", { name: "Quiz opslaan" });
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "Vul elke vraag" })).toBeVisible();

  await chooseOption(page.getByLabel("Soort"), "Kruiswoordraadsel");
  const words = [["zon", "Geeft licht overdag"], ["blad", "Groen deel van een plant"], ["zuurstof", "Gas dat planten maken"]];
  for (const [index, [word, clue]] of words.entries()) {
    const group = page.getByRole("group", { name: `Woord ${index + 1}` });
    await group.getByLabel("Woord (alleen letters)").fill(index === 0 ? "z o n" : word!);
    await group.getByLabel("Omschrijving").fill(clue!);
  }
  await save.click();
  await expect(page.getByRole("alert").filter({ hasText: "alleen uit letters" })).toBeVisible();
  await page.getByRole("group", { name: "Woord 1" }).getByLabel("Woord (alleen letters)").fill("zon");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Quiz opgeslagen." })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Soort")).toHaveText("Kruiswoordraadsel");
  await expect(page.getByRole("group", { name: "Woord 3" }).getByLabel("Woord (alleen letters)")).toHaveValue("zuurstof");
  expect((await apiRequest(page, `${courseApi}/publish`, "POST", {})).status).toBe(200);

  const employees = (await apiRequest(page, "/api/organizations/employees", "GET")).body as {
    employees: Array<{ id: string; email: string }>;
  };
  const member = employees.employees.find(({ email }) => email === e2e.users.memberA.email)!;
  const target = { type: "member", targetId: member.id };
  expect((await apiRequest(page, `${courseApi}/assignments`, "PUT", target)).status).toBe(200);
  const learnerContext = await browser.newContext({ baseURL });
  try {
    const learnerPage = await learnerContext.newPage();
    await login(learnerPage, e2e.users.memberA);
    await learnerPage.goto(`/learn/courses/${courseId}/quizzes/${lessonId}`);
    await expect(learnerPage.getByText("Kruiswoordraadsel", { exact: true })).toBeVisible();
    expect((await learnerPage.content()).toLowerCase()).not.toContain("zuurstof");
    await learnerPage.getByRole("button", { name: "Start het kruiswoordraadsel" }).click();
    await learnerPage.getByRole("button", { name: "Quiz indienen" }).click();
    await expect(learnerPage.getByRole("alert").filter({ hasText: "Vul eerst letters" })).toBeVisible();
    for (const [word, clue] of words) {
      await learnerPage.getByRole("button", { name: new RegExp(clue!) }).click();
      await learnerPage.keyboard.type(word!);
    }
    await learnerPage.setViewportSize({ width: 375, height: 812 });
    await assertNoHorizontalOverflow(learnerPage);
    await learnerPage.setViewportSize({ width: 1280, height: 720 });
    await learnerPage.getByRole("button", { name: "Quiz indienen" }).click();
    await expect(learnerPage.getByRole("status").filter({ hasText: "3 van 3 punten" })).toBeVisible();
  } finally {
    await learnerContext.close();
    await apiRequest(page, `${courseApi}/assignments`, "DELETE", target);
  }
});
