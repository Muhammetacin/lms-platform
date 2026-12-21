import { Pool } from "pg";
import { validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { login } from "./support/flows.ts";

// LMS-140: a teacher creates a class badge, hands it to a learner and the learner sees it on the profile.
test("a class badge handed out by staff appears on the learner profile", async ({ page, browser, e2e }) => {
  const title = `Surah Al-Fatiha ${crypto.randomUUID().slice(0, 6)}`;
  await login(page, e2e.users.adminA);
  await page.goto("/admin/badges");
  await expect(page.getByRole("heading", { name: "Klasbadges", level: 1 })).toBeVisible();
  const newBadge = page.getByRole("button", { name: "Nieuwe klasbadge" });
  if (await newBadge.isVisible()) await newBadge.click();
  await page.getByLabel("Naam (Nederlands)").fill(title);
  await page.getByLabel("Naam (Turks, optioneel)").fill("Fatiha suresi");
  await page.getByLabel("Omschrijving (Nederlands, optioneel)").fill("Uit het hoofd opgezegd in de klas.");
  await page.getByText("Zilver (+40 XP)").click();
  await page.getByRole("button", { name: "Klasbadge maken" }).click();
  await page.waitForURL(/\/admin\/badges\/[0-9a-f-]+$/i);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();

  await page.getByLabel("Zoeken").fill("MEMBER");
  await page.getByRole("checkbox", { name: "MEMBER", exact: true }).check();
  await page.getByLabel("Notitie (optioneel, zichtbaar voor de leerling)").fill("Opgezegd op zaterdag");
  await page.getByRole("button", { name: "Toekennen aan 1 leerling(en)" }).click();
  await expect(page.getByRole("status")).toHaveText("Toegekend aan 1 leerling(en).");
  const holders = page.getByRole("region", { name: /Leerlingen met deze badge/ });
  await expect(holders.getByText("MEMBER", { exact: true })).toBeVisible();
  // A handed-out badge can no longer be deleted.
  await expect(page.getByRole("button", { name: "Verwijderen" })).toHaveCount(0);

  const learner = await browser.newContext();
  try {
    const learnerPage = await learner.newPage();
    await login(learnerPage, e2e.users.memberA);
    await learnerPage.goto("/learn/profile");
    const badges = learnerPage.getByRole("region", { name: "Klasbadges" });
    await expect(badges.getByRole("heading", { name: title })).toBeVisible();
    await expect(badges.getByText("Opgezegd op zaterdag")).toBeVisible();
    await expect(badges.getByText(/Zilver · \+40 XP/)).toBeVisible();
  } finally {
    await learner.close();
  }

  // v1.4.25 (#215d): intrekken staat in het meer-menu van de leerling.
  await page.locator('summary[aria-label="Meer acties voor MEMBER"]').click();
  await page.getByRole("button", { name: "Badge intrekken bij MEMBER" }).click();
  await expect(page.getByText("Nog niemand heeft deze badge.")).toBeVisible();
});

// LMS-140 part 2: a yearly badge that is about to expire shows up for review and is approved again.
test("a yearly class badge is listed for review and can be approved again", async ({ page, browser, e2e }) => {
  const title = `Dua voor het slapen ${crypto.randomUUID().slice(0, 6)}`;
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  try {
    await login(page, e2e.users.adminA);
    await page.goto("/admin/badges");
    const newBadge = page.getByRole("button", { name: "Nieuwe klasbadge" });
    if (await newBadge.isVisible()) await newBadge.click();
    await page.getByLabel("Naam (Nederlands)").fill(title);
    await page.getByLabel("De leraar moet deze badge regelmatig opnieuw goedkeuren").check();
    await expect(page.getByLabel("Geldig (maanden na goedkeuring)")).toHaveValue("12");
    await page.getByRole("button", { name: "Klasbadge maken" }).click();
    await page.waitForURL(/\/admin\/badges\/[0-9a-f-]+$/i);
    const badgeId = new URL(page.url()).pathname.split("/").at(-1)!;
    await expect(page.getByText(/Elk jaar controleren/)).toBeVisible();

    await page.getByLabel("Zoeken").fill("MEMBER");
    await page.getByRole("checkbox", { name: "MEMBER", exact: true }).check();
    await page.getByRole("button", { name: "Toekennen aan 1 leerling(en)" }).click();
    await expect(page.getByText(/Geldig tot/)).toBeVisible();

    // Let the grant expire yesterday.
    await db.query(`UPDATE "ClassBadgeAward" SET "approvedAt" = now() - interval '366 days', "expiresAt" = now() - interval '1 day' WHERE "badgeId" = $1`, [badgeId]);

    const learner = await browser.newContext();
    try {
      const learnerPage = await learner.newPage();
      await login(learnerPage, e2e.users.memberA);
      await learnerPage.goto("/learn/profile");
      const badges = learnerPage.getByRole("region", { name: "Klasbadges" });
      await expect(badges.getByRole("article", { name: title }).getByText(/Verlopen op/)).toBeVisible();
    } finally {
      await learner.close();
    }

    await page.goto("/admin/badges");
    const review = page.getByRole("region", { name: /Te controleren/ });
    await expect(review.getByText(title)).toBeVisible();
    await review.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Opnieuw goedkeuren voor MEMBER" }).click();
    await expect(review.getByText(title)).toHaveCount(0);
    const { rows } = await db.query<{ valid: boolean }>(`SELECT "expiresAt" > now() + interval '360 days' AS valid FROM "ClassBadgeAward" WHERE "badgeId" = $1`, [badgeId]);
    expect(rows).toEqual([{ valid: true }]);
  } finally {
    await db.end();
  }
});
