import { expect, test, type Locator, type Page } from "@playwright/test";

/** Zelfde waarden als bij het bouwen in CI (.github/workflows/ci.yml). */
const formPath = "/demo-aanvraag";
const loginPath = "/aanmelden";
const widths = [1280, 1140, 1060, 768, 390, 320];
const paths = { tr: "/", nl: "/nl/" } as const;
type Language = keyof typeof paths;

/** Zoekt op de hele pagina naar alles wat er kapot uitziet: te breed, te klein om te raken, dode links, vergeten vertalingen. */
async function problems(page: Page, language: Language) {
  return page.evaluate((lang) => {
    const found = new Set<string>();
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.width > 1 && box.height > 1 && getComputedStyle(element).visibility !== "hidden";
    };
    const name = (element: Element) => `${element.getAttribute("class") ?? element.tagName} "${(element.textContent ?? "").trim().slice(0, 30)}"`;
    if (document.documentElement.scrollWidth > window.innerWidth) found.add(`pagina te breed: ${document.documentElement.scrollWidth}`);
    for (const element of document.body.querySelectorAll("*")) {
      if (!visible(element) || element.closest("svg") || element.matches(".k-visually-hidden, .l-field, :has(> .l-field), :has(> * > .l-field), :has(> * > * > .l-field)")) continue;
      const style = getComputedStyle(element);
      if (element.clientWidth && element.scrollWidth > element.clientWidth + 1 && style.display !== "inline" && !["auto", "scroll"].includes(style.overflowX)) found.add(`steekt uit: ${name(element)}`);
    }
    for (const element of document.querySelectorAll("button, summary, a, input:not([type=radio]), label:has(input)")) {
      if (!visible(element)) continue;
      if (element.getBoundingClientRect().height < 43.5 && !element.matches(".admin-brand, .course-builder-dialog__close")) found.add(`te klein om te raken: ${name(element)}`);
      if (element.matches("button, a, summary") && !(element.textContent ?? "").trim() && !element.getAttribute("aria-label")) found.add(`zonder naam: ${element.outerHTML.slice(0, 80)}`);
    }
    if (document.querySelector("select")) found.add("standaardkeuzelijst van de browser");
    const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
    ids.filter((id, index) => ids.indexOf(id) !== index).forEach((id) => found.add(`dubbel id: ${id}`));
    for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href^='#']")) if (!document.querySelector(link.getAttribute("href")!)) found.add(`dode link: ${link.getAttribute("href")}`);
    for (const image of document.images) if (image.complete && !image.naturalWidth) found.add(`beeld ontbreekt: ${image.src}`);
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (words.nextNode()) {
      const node = words.currentNode;
      if (!visible(node.parentElement!) || node.parentElement!.closest("script, style, .k-visually-hidden")) continue;
      for (const match of node.textContent!.matchAll(/\p{L}{4,}/gu)) {
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        if (new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size > 1) found.add(`woord afgebroken: ${match[0]}`);
      }
    }
    const text = document.body.innerText;
    const raw = /.{0,20}(undefined|NaN|\[object|\[[A-Za-z][a-z -]+\]).{0,20}/.exec(text);
    if (raw) found.add(`plaatshouder: ${raw[0]}`);
    if (lang === "tr") {
      // Zonder "de" en "en": dat zijn ook Turkse woorden.
      const dutch = /(?<!\p{L})(het|een|van|met|uw|je|voor|op|niet|zijn|leerling|leerlingen|lessen|klas|deze|kies|alle|aanwezig|geen)(?!\p{L})/iu;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const parent = walker.currentNode.parentElement!;
        const words = walker.currentNode.textContent!.trim();
        if (words && !parent.closest("[lang=nl], script, style") && dutch.test(words)) found.add(`nog Nederlands: ${words.slice(0, 60)}`);
      }
      for (const element of document.querySelectorAll("body [aria-label], body [data-label]")) for (const attribute of ["aria-label", "data-label"]) {
        const words = element.getAttribute(attribute);
        if (words && !element.closest("[lang=nl]") && dutch.test(words)) found.add(`nog Nederlands (${attribute}): ${words}`);
      }
    }
    return [...found];
  }, language);
}

async function open(page: Page, width: number, language: Language) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(paths[language], { waitUntil: "networkidle" });
  const check = async (where: string) => expect.soft(await problems(page, language), where).toEqual([]);
  return { errors, check, phone: page.locator(".l-phone") };
}

const tour = async (page: Page, index: number) => {
  const tile = page.locator(".l-choice .ai-workplace-tile").nth(index);
  await tile.click();
  await expect(tile.locator("input")).toBeChecked();
};
const primary = (phone: Locator) => phone.locator(".primary-action").last();

for (const width of widths) for (const language of ["tr", "nl"] as const) {
  test.describe(`${width} px ${language}`, () => {
    test("kop, taalkeuze, menu en trap", async ({ page }) => {
      const { errors, check } = await open(page, width, language);
      await expect(page.locator("html")).toHaveAttribute("lang", language === "tr" ? "tr-TR" : "nl-BE");
      await check("start");

      const picker = page.locator("details.language-picker");
      await picker.locator("summary").focus();
      await page.keyboard.press("Enter");
      await expect(picker).toHaveAttribute("open", "");
      const box = (await picker.locator(".language-picker-options").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await check("taalkeuze");
      await page.keyboard.press("Escape");
      await expect(picker).not.toHaveAttribute("open", "");
      await picker.locator("summary").click();
      await page.mouse.click(5, 400);
      await expect(picker).not.toHaveAttribute("open", "");

      const menu = page.locator(".mobile-menu-button");
      const headerLinks = width >= 1060 ? page.locator(".l-nav a") : page.locator(".l-sheet a[href^='#']");
      if (width < 1060) {
        await menu.click();
        await check("menu");
        await page.keyboard.press("Escape");
        await expect(page.locator(".l-sheet")).toHaveCount(0);
        await expect(menu).toBeFocused();
        await menu.click();
      } else await expect(menu).toBeHidden();
      const tops = await headerLinks.evaluateAll((links) => links.map((link) => (document.querySelector(link.getAttribute("href")!) as HTMLElement).offsetTop));
      expect(tops).toHaveLength(7);
      expect(tops).toEqual([...tops].sort((a, b) => a - b));
      const login = page.locator(`a[href='${loginPath}']:visible`);
      await expect(login).toHaveCount(1);
      await headerLinks.and(page.locator("[href='#vragen']")).click();
      await expect(page.locator(".l-sheet")).toHaveCount(0);
      await expect.poll(() => page.locator("#vragen").evaluate((element) => Math.round(element.getBoundingClientRect().top))).toBeGreaterThan(40);
      expect(await page.locator("#vragen").evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(130);

      for (let step = 0; step < 3; step++) {
        await page.locator(".l-pick").nth(step).click();
        await check(`trede ${step}`);
        const [content, room] = await page.locator(".l-body").nth(step).evaluate((element) => [element.scrollHeight, element.clientHeight]);
        expect(content).toBeLessThanOrEqual(room! + 1);
      }
      await page.locator(".l-pick").first().click();
      await page.locator(".l-body a").click();
      await expect(page.locator(".l-choice input").nth(2)).toBeChecked();
      expect(errors).toEqual([]);
    });

    test("klasboek, ouder, quiz en scorebord", async ({ page }) => {
      const { errors, check, phone } = await open(page, width, language);
      await check("klasboek");
      await primary(phone).click();
      await expect(phone.getByRole("alert")).toBeVisible();
      await check("klasboek leeg");
      const emre = phone.locator(".classbook-attendance-row").nth(2);
      await emre.locator("label").nth(1).click();
      await emre.locator(".classbook-note input").fill("Bus kaçtı");
      await phone.locator(".classbook-attendance-summary button").click();
      await expect(phone.locator("input[type=radio]:checked")).toHaveCount(6);
      await expect(emre.locator("input").nth(1)).toBeChecked();
      await check("klasboek ingevuld");
      await primary(phone).click();
      await check("klasboek opgeslagen");
      await phone.locator(".primary-action").click();
      await expect(phone).toContainText("Bus kaçtı");
      await expect(phone).toContainText("Geç kaldı");
      await check("ouder");
      await phone.locator(".user-menu-languages button[lang=nl]").click();
      await expect(phone).toContainText("Te laat");
      await tour(page, 0);
      await phone.locator(".secondary-action").click();
      await expect(phone.locator("input[type=radio]:checked")).toHaveCount(6);
      await phone.locator(".form-actions .secondary-action").click();
      await expect(phone.locator("input[type=radio]:checked")).toHaveCount(0);

      await tour(page, 2);
      await primary(phone).click();
      await expect(phone.getByRole("alert")).toBeVisible();
      for (const [question, answer] of [1, 1, 0].entries()) {
        await phone.locator(".quiz-option").nth(answer).click();
        await check(`quizvraag ${question + 1}`);
        if (question === 1) {
          await phone.locator(".secondary-action").click();
          await expect(phone.locator("input:checked")).toHaveCount(1);
          await primary(phone).click();
        }
        await primary(phone).click();
      }
      await expect(phone.locator(".k-score-ring-number")).toHaveText("3/3");
      await check("quizuitslag");
      await phone.locator(".primary-action").click();
      for (let period = 0; period < 3; period++) {
        await phone.locator(".ranking-segment button").nth(period).click();
        await expect(phone.locator("tr[data-own=true] .ranking-place")).toHaveText("4");
        await check(`scorebord ${period}`);
      }
      expect(errors).toEqual([]);
    });

    test("trofeeën, rapport en AI", async ({ page }) => {
      const { errors, check, phone } = await open(page, width, language);
      await tour(page, 4);
      await check("trofeeën");
      const trophies = phone.locator(".profile-trophy-button");
      await expect(trophies).toHaveCount(22);
      for (let index = 0; index < 22; index++) {
        await trophies.nth(index).click();
        await expect(phone.getByRole("dialog")).toBeVisible();
        if (index % 7 === 0) await check(`trofee ${index}`);
        if (index % 2) await page.keyboard.press("Escape");
        else await phone.locator(".course-builder-dialog__close").click();
        await expect(phone.getByRole("dialog")).toHaveCount(0);
        await expect(trophies.nth(index)).toBeFocused();
      }
      await tour(page, 5);
      await check("rapport maand");
      await phone.locator(".report-period button").nth(1).click();
      await expect(phone).toContainText("312");
      await check("rapport schooljaar");
      await tour(page, 6);
      for (let kind = 0; kind < 5; kind++) {
        await phone.locator(".ai-workplace-tile").nth(kind).click();
        await check(`AI ${kind}`);
      }
      expect(errors).toEqual([]);
    });

    test("vragen en formulier", async ({ page }) => {
      const { errors, check } = await open(page, width, language);
      const questions = page.locator(".l-faq");
      await expect(questions).toHaveCount(7);
      for (let index = 1; index < 7; index++) await questions.nth(index).locator("summary").click();
      await expect(page.locator(".l-faq[open]")).toHaveCount(7);
      await check("vragen");

      const submit = page.locator(".l-form button[type=submit]");
      await submit.click();
      await expect(page.locator(".l-form .field-error")).toHaveCount(4);
      await page.locator(".l-form-privacy summary").click();
      await expect(page.locator(".l-form-privacy a")).toBeVisible();
      await page.locator("#demo-name").focus();
      await expect(page.locator("#demo-name")).toBeFocused();
      await check("formulierfouten");
      await page.fill("#demo-name", "Test");
      await expect(page.locator(".l-form .field-error")).toHaveCount(3);
      await page.fill("#demo-school", "Okul");
      await page.fill("#demo-email", "test@example.com");
      const size = page.locator("#demo-size");
      const list = page.getByRole("listbox");
      await size.focus();
      await page.keyboard.press("ArrowDown");
      await expect(list).toBeVisible();
      expect(await list.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
      await check("keuzelijst");
      await page.keyboard.press("Escape");
      await expect(list).toHaveCount(0);
      await size.click();
      await page.getByRole("option").nth(3).click();
      await expect(size).toContainText("300");
      await expect(size).toBeFocused();
      await page.locator("#demo-language").focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await expect(page.locator("input[name=language]")).toHaveValue("nl");
      await expect(page.locator(".l-form .field-error")).toHaveCount(0);

      // Van taal wisselen bewaart wat er al staat en geeft de pagina het adres van die taal.
      const other = language === "tr" ? "nl" : "tr";
      const picker = page.locator("details.language-picker");
      await picker.locator("summary").click();
      await picker.locator(`button[lang=${other}]`).click();
      await expect(page).toHaveURL(paths[other]);
      await expect(page.locator("html")).toHaveAttribute("lang", other === "tr" ? "tr-TR" : "nl-BE");
      await expect(page.locator("#demo-name")).toHaveValue("Test");
      await picker.locator("summary").click();
      await picker.locator(`button[lang=${language}]`).click();

      let status = 500;
      const sent: unknown[] = [];
      await page.route(`**${formPath}`, async (route) => {
        sent.push(route.request().postDataJSON());
        await route.fulfill({ status, body: "" });
      });
      await submit.click();
      await expect(page.locator(".l-form [role=alert]")).toBeVisible();
      await expect(page.locator("#demo-name")).toHaveValue("Test");
      await check("versturen mislukt");
      status = 204;
      await page.locator("#demo-email").press("Enter");
      await expect(page.locator(".l-form[role=status]")).toBeVisible();
      expect(sent[1]).toEqual({ name: "Test", school: "Okul", email: "test@example.com", phone: "", size: "300", language: "nl" });
      await check("bedankt");
      await page.locator(".l-form[role=status] button").click();
      await expect(page.locator("#demo-name")).toHaveValue("");
      expect(errors.filter((error) => !error.includes("500"))).toEqual([]);
    });
  });
}

test("zoekmachines slaan de website over zolang er geen adres is", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
});
