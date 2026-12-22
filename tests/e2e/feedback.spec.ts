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
  await dialog.getByRole("button", { name: "Melding versturen" }).click();
  const thanks = page.getByRole("dialog", { name: "Bedankt voor je melding" });
  await expect(thanks.getByText(/geregistreerd als KD-\d{4}/)).toBeVisible();
  // v1.1.8: a school administrator only submits; viewing is for the directeur and the platformbeheerder.
  await expect(thanks.getByRole("link", { name: "Melding bekijken" })).toHaveCount(0);
  await thanks.getByRole("button", { name: "Sluiten" }).last().click();
  await expect(page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Meldingen" })).toHaveCount(0);
  await page.goto("/admin/feedback");
  await expect(page.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
  expect((await page.request.get("/api/feedback")).status()).toBe(403);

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
