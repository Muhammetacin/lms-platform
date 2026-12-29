import { Pool } from "pg";
import { assertCurrentDatabase, validateE2EDatabaseUrl } from "./support/database-url.ts";
import { expect, test } from "./support/fixtures.ts";
import { login } from "./support/flows.ts";

// LMS-145: staff report a bug with a pasted screenshot, follow it under Meldingen; the directeur reads the school.
test("staff report a bug with a screenshot and the directeur reads it", async ({ page, browser, e2e }) => {
  const title = `Opslaan werkt niet ${crypto.randomUUID().slice(0, 6)}`;
  await login(page, e2e.users.adminA);
  await page.goto("/admin/courses");
  await page.getByRole("button", { name: "Melden" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Bug, idee of vraag melden" });
  await expect(dialog).toBeVisible();
  // v1.4.28 (#216): the kind is a group of tiles (Bug first); the send button stays in view while the fields scroll.
  const kinds = dialog.getByRole("group", { name: "Wat wil je melden?" });
  await expect(kinds.getByRole("radio")).toHaveCount(6);
  await expect(kinds.getByRole("radio", { name: /^Bug/ })).toBeChecked();
  await kinds.getByRole("radio", { name: /^Vraag/ }).check({ force: true });
  await expect(dialog.getByLabel("Stappen om het na te doen")).toHaveCount(0);
  await kinds.getByText("Bug", { exact: true }).click();
  await expect(kinds.getByRole("radio", { name: /^Bug/ })).toBeChecked();
  await expect(dialog.getByRole("button", { name: "Melding versturen" })).toBeInViewport();
  await dialog.getByLabel("Titel").fill(title);
  await dialog.getByLabel("Beschrijving").fill("Na Opslaan gebeurt er niets.");
  // A bug needs the three bug fields.
  await dialog.getByLabel("Stappen om het na te doen").fill("1. Open een cursus\n2. Klik Opslaan");
  await dialog.getByLabel("Wat verwachtte je?").fill("De cursus wordt opgeslagen");
  await dialog.getByLabel("Wat gebeurde er?").fill("Niets");
  await dialog.getByLabel("Beschrijving").evaluate(async (element) => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 30;
    canvas.getContext("2d")!.fillRect(0, 0, 40, 30);
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!), "image/png"));
    const data = new DataTransfer();
    data.items.add(new File([blob], "image.png", { type: "image/png" }));
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(dialog.getByRole("img", { name: /^screenshot-.*\.png$/ })).toBeVisible();
  await expect(dialog.getByText("/admin/courses")).toBeAttached();
  // v2.0.43: the text field styles made this checkbox a tall box; it is a small square like every other checkbox.
  const consent = await dialog.getByRole("checkbox", { name: "Technische gegevens meesturen" }).boundingBox();
  expect([consent?.width, consent?.height]).toEqual([18, 18]);
  await dialog.getByRole("button", { name: "Melding versturen" }).click();
  const thanks = page.getByRole("dialog", { name: "Bedankt voor je melding" });
  await expect(thanks.getByText(/geregistreerd als KD-\d{4}/)).toBeVisible();
  // v1.5.4: the submitter opens their own report and reads the answer; the rest of the school stays closed.
  await thanks.getByRole("link", { name: "Melding bekijken" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  const ticketPath = new URL(page.url()).pathname;
  const ticketId = ticketPath.split("/").at(-1)!;
  const db = new Pool({ connectionString: validateE2EDatabaseUrl(process.env.E2E_DATABASE_URL ?? "").href, max: 1 });
  let foreignTicketId = "";
  try {
    assertCurrentDatabase((await db.query<{ name: string }>("SELECT current_database() AS name")).rows[0]?.name ?? "");
    // A report of the directeur, in the same school.
    foreignTicketId = (await db.query<{ id: string }>(
      `INSERT INTO "FeedbackTicket" (id, "organizationId", "authorUserId", category, title, description, "createdAt", "updatedAt") SELECT gen_random_uuid(), $1, id, 'QUESTION', 'Vraag van de directeur', 'Vertrouwelijk', now(), now() FROM "User" WHERE email = $2 RETURNING id`,
      [e2e.organizationA.id, e2e.users.ownerA.email])).rows[0].id;
    await db.query(
      `INSERT INTO "FeedbackComment" (id, "ticketId", "authorUserId", kind, body, "createdAt") SELECT gen_random_uuid(), $1, id, 'COMMENT', 'Welke browser gebruik je?', now() FROM "User" WHERE email = $2`,
      [ticketId, e2e.users.ownerB.email]);
    await db.query(
      `INSERT INTO "FeedbackComment" (id, "ticketId", "authorUserId", kind, body, "createdAt") SELECT gen_random_uuid(), $1, id, 'INTERNAL_NOTE', 'Geheime notitie', now() FROM "User" WHERE email = $2`,
      [ticketId, e2e.users.ownerB.email]);
  } finally {
    await db.end();
  }
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Meldingen" }).click();
  await expect(page.getByRole("link", { name: "Hele school" })).toHaveCount(0);
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByText("Welke browser gebruik je?")).toBeVisible();
  await expect(page.getByText("Geheime notitie")).toHaveCount(0);
  const reply = page.getByRole("button", { name: "Reageren", exact: true });
  // Text typed before React has taken over the page does not count yet; type again until the button wakes up.
  await expect(async () => {
    await page.getByRole("textbox", { name: /reactie/i }).fill("");
    await page.getByRole("textbox", { name: /reactie/i }).fill("Firefox op Windows");
    await expect(reply).toBeEnabled({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await reply.click();
  await expect(page.locator(".fb-bubble", { hasText: "Firefox op Windows" })).toBeVisible();
  expect((await page.request.get("/api/feedback?scope=school")).status()).toBe(403);

  // A colleague's report looks like it does not exist.
  expect((await page.request.get(`/api/feedback/${foreignTicketId}`)).status()).toBe(404);
  await page.goto(`/admin/feedback/${foreignTicketId}`);
  await expect(page.getByText("Vraag van de directeur")).toHaveCount(0);

  const director = await browser.newContext();
  try {
    const directorPage = await director.newPage();
    await login(directorPage, e2e.users.ownerA);
    await directorPage.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Meldingen" }).click();
    await directorPage.getByRole("link", { name: "Hele school" }).click();
    await directorPage.getByRole("link", { name: title }).click();
    await expect(directorPage.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(directorPage.getByText("Nieuw", { exact: true })).toBeVisible();
    await expect(directorPage.getByRole("img", { name: /^screenshot-.*\.png$/ })).toBeVisible();
    await expect(directorPage.getByText("Alleen de indiener kan reageren.")).toBeVisible();
    await expect(directorPage.getByRole("button", { name: "Screenshot toevoegen" })).toHaveCount(0);
  } finally {
    await director.close();
  }

  const learner = await browser.newContext();
  try {
    const learnerPage = await learner.newPage();
    await login(learnerPage, e2e.users.memberA);
    expect((await learnerPage.request.get("/api/feedback")).status()).toBe(403);
  } finally {
    await learner.close();
  }
});
