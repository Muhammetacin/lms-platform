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

  await page.getByRole("button", { name: "Badge intrekken bij MEMBER" }).click();
  await expect(page.getByText("Nog niemand heeft deze badge.")).toBeVisible();
});
