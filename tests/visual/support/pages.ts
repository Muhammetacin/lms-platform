import type { Page } from "@playwright/test";

/** De demo-accounts per rol (Weekendschool Yıldız). Publiek = niet aangemeld. */
export const visualRoles = {
  publiek: null,
  leerling: "emre.aydin@yildiz.example.com",
  leraar: "elif.kaya@yildiz.example.com",
  schoolbeheerder: "beheer@yildiz.example.com",
  // v1.4.9: een leerling die halverwege is (engagement 0,6 in de demo-seed) en de platformbeheerder.
  "leerling-halverwege": "yusuf.demir@yildiz.example.com",
  platformbeheerder: "directeur@yildiz.example.com",
} as const;

/** De rol die global-setup platformbeheerder maakt (scripts/configure-platform-admin.mjs). */
export const visualPlatformAdmin = visualRoles.platformbeheerder;

export type VisualRole = keyof typeof visualRoles;

export type VisualPage = {
  name: string;
  role: VisualRole;
  /** Vast adres, of een stap die het adres opzoekt (de demo-seed maakt bij elke run nieuwe id's). */
  path: string | ((page: Page) => Promise<string>);
  /** Ook in alle thema's en in het Turks vastleggen. */
  key?: boolean;
  /** Verwachte HTTP-status (standaard onder 400), bv. 404 voor de pagina die niet bestaat. */
  status?: number;
  /** v1.4.14: stappen na het laden, bv. een quiz starten en een antwoord kiezen. */
  prepare?: (page: Page) => Promise<void>;
  /** v1.4.15: alleen het zichtbare deel vastleggen, bv. een dialoog (de achtergrond dekt alleen het venster). */
  viewportOnly?: boolean;
};

/** v1.4.28: Melden staat op de telefoon in de menulade. */
async function openFeedbackDialog(page: Page) {
  const menu = page.getByRole("button", { name: "Menu openen" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name: "Melden" }).filter({ visible: true }).first().click();
}

/** v1.4.14: de quiz die de leerling halverwege nu moet maken (lesregel met status "nu"). */
async function currentQuizHref(page: Page) {
  const course = await busyCourseHref(page);
  await page.goto(course);
  const href = await page.locator('.k-lesson-row[data-status="now"] a[href*="/quizzes/"]').first().getAttribute("href");
  if (!href) throw new Error(`No current quiz found on ${course}.`);
  return href;
}

/** v1.4.14: een quiz die de leerling halverwege al heeft gemaakt (toont het resultaat). */
async function doneQuizHref(page: Page) {
  await page.goto("/learn");
  const courses = await page.locator('.k-course-grid a[href^="/learn/courses/"]').evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute("href")!))]);
  for (const course of courses) {
    await page.goto(course);
    const href = await page.locator('.k-lesson-row[data-status="done"] a[href*="/quizzes/"]').first().getAttribute("href", { timeout: 1000 }).catch(() => null);
    if (href) return href;
  }
  throw new Error("No finished quiz found for the halfway learner.");
}

/** v1.4.15 (#212): het profiel van een klasgenoot, via het scorebord. */
async function classmateHref(page: Page) {
  await page.goto("/learn/leaderboard");
  const href = await page.locator('a[href^="/learn/profiles/"]').first().getAttribute("href");
  if (!href) throw new Error("No classmate found on the leaderboard.");
  return href;
}

async function firstCourseHref(page: Page) {
  await page.goto("/learn/catalog");
  const href = await page.locator('a[href^="/learn/courses/"]').first().getAttribute("href");
  if (!href) throw new Error("No course link found in the catalogue.");
  return href;
}

/** De eerste cursus op de startpagina (de leerling halverwege heeft alleen cursussen die nog bezig zijn). */
async function busyCourseHref(page: Page) {
  await page.goto("/learn");
  // v1.4.12: the course card itself (the "Ga verder" button links straight to a lesson).
  const href = await page.locator('.k-course-grid a.k-stretched-link[href^="/learn/courses/"]').first().getAttribute("href");
  if (!href) throw new Error("No course found for the halfway learner.");
  return href;
}

/** v1.4.11: de eerste les van een bepaald soort in de cursus van de leerling halverwege. */
function lessonOfKind(kind: "lessons" | "tasks" | "quizzes") {
  return async (page: Page) => {
    const course = await busyCourseHref(page);
    await page.goto(course);
    const href = await page.locator(`main a[href*="/${kind}/"]`).first().getAttribute("href");
    if (!href) throw new Error(`No ${kind} link found on ${course}.`);
    return href;
  };
}

/** v1.4.18: de klas met een les vandaag (Groep 3-4 in de demo-seed). */
async function openTodayClass(page: Page) {
  await page.locator(".classbook-tabs a").filter({ hasText: "Groep 3-4" }).click();
  await page.locator(".classbook-today").first().waitFor();
}

/** v1.4.22 (#215c): een pagina onder de eerste gepubliceerde cursus in beheer (de browsertests maken er een concept bij). */
function adminCourseSubpage(subpage: "progress" | "assignments" | "") {
  return async (page: Page) => {
    await page.goto("/admin/courses");
    const hrefs = await page.locator("main tr", { has: page.getByText(/^(Gepubliceerd|Yayımlandı)$/) }).locator('a[href^="/admin/courses/"]').evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
    const href = hrefs.map((value) => value.match(/^\/admin\/courses\/[0-9a-f-]{36}/)?.[0]).find(Boolean);
    if (!href) throw new Error("No course found in the course overview.");
    return subpage ? `${href}/${subpage}` : href;
  };
}

/** v1.4.21 (#215): het klasdetail van de eerste klas (Groep 3-4 in de demo-seed). */
async function firstClassHref(page: Page) {
  await page.goto("/admin/teams");
  const href = await page.locator('.k-data-list a.k-person-cell-name[href^="/admin/teams/"]').first().getAttribute("href");
  if (!href) throw new Error("No class found on the classes page.");
  return href;
}

/** v1.4.21 (#215): de pagina van een leerling (de eerste leerling in de lijst). */
async function firstLearnerHref(page: Page) {
  await page.goto("/admin/employees");
  const row = page.getByRole("row").filter({ has: page.locator('td[data-column="role"]', { hasText: /^(Leerling|Öğrenci)$/ }) }).first();
  const href = await row.locator('a.k-person-cell-name[href^="/admin/employees/"]').first().getAttribute("href");
  if (!href) throw new Error("No learner found on the learners page.");
  return href;
}

/** De sleutelpagina's uit de inventaris (#206): één per paginagroep. */
export const visualPages: VisualPage[] = [
  { name: "aanmelden", role: "publiek", path: "/login", key: true },
  { name: "leerling-start", role: "leerling", path: "/learn", key: true },
  { name: "catalogus", role: "leerling", path: "/learn/catalog" },
  { name: "cursus", role: "leerling", path: firstCourseHref, key: true },
  { name: "scorebord", role: "leerling", path: "/learn/leaderboard" },
  { name: "eigen-profiel", role: "leerling", path: "/learn/profile", key: true },
  { name: "leerling-klasboek", role: "leerling", path: "/learn/klasboek" },
  { name: "leraar-start", role: "leraar", path: "/admin", key: true },
  { name: "leraar-klasboek", role: "leraar", path: "/admin/klasboek" },
  { name: "nakijken", role: "leraar", path: "/admin/nakijken", key: true },
  { name: "klasbadges", role: "leraar", path: "/admin/badges" },
  { name: "leerlingen-en-leraren", role: "schoolbeheerder", path: "/admin/employees" },
  // v1.4.26 (#215d): rapportage met tegels, weekgrafiek en cursuslijst.
  { name: "rapportage", role: "schoolbeheerder", path: "/admin/reports", key: true },
  // v1.4.28 (#216): het meldvenster open boven Cursussen.
  {
    name: "melden", role: "leraar", path: "/admin/courses", viewportOnly: true,
    prepare: async (page) => {
      await openFeedbackDialog(page);
      await page.getByRole("dialog", { name: "Bug, idee of vraag melden" }).waitFor();
    },
  },
  // v1.4.29 (#216): een melding openen (de demomelding van Elif, via Hele school).
  {
    name: "melding", role: "platformbeheerder", key: true,
    path: async (page) => {
      await page.goto("/admin/feedback?scope=school");
      const href = await page.getByRole("link", { name: "Quiz telt een goed antwoord als fout" }).first().getAttribute("href");
      if (!href) throw new Error("No demo feedback ticket found.");
      return href;
    },
  },
  // v1.4.30 (#216): het cursusvoorbeeld van de eerste cursus.
  {
    name: "cursusvoorbeeld", role: "schoolbeheerder", key: true,
    path: async (page) => (await adminCourseSubpage("")(page)).replace(/^\/admin\/courses\/([0-9a-f-]{36})$/, "/courses/$1/preview"),
  },
  // v1.4.34: AI-assistent; de school ziet alleen aan of uit, de platformbeheerder ook budget, verbruik en instellingen.
  // v1.6.1: AI-werkplek. Zonder AI-koppeling ziet de school "staat nog niet aan"; Eerder gemaakt en Instellingen als tab.
  { name: "ai-assistent", role: "schoolbeheerder", path: "/admin/ai" },
  { name: "ai-eerder-gemaakt", role: "leraar", path: "/admin/ai?tab=eerder" },
  { name: "ai-instellingen", role: "platformbeheerder", path: "/admin/ai?tab=instellingen" },
  // v1.4.27 (#215d): auditlog (alleen de directeur).
  { name: "auditlog", role: "platformbeheerder", path: "/admin/audit" },
  // v1.4.9 (Kademe 2.0, gedeelde onderdelen): staalkaart, halverwege, toestanden en platformbeheer.
  { name: "onderdelen", role: "publiek", path: "/onderdelen", key: true },
  { name: "leerling-halverwege-start", role: "leerling-halverwege", path: "/learn", key: true },
  { name: "cursus-halverwege", role: "leerling-halverwege", path: busyCourseHref, key: true },
  { name: "lesscherm", role: "leerling-halverwege", path: lessonOfKind("lessons"), key: true },
  { name: "opdracht", role: "leerling-halverwege", path: lessonOfKind("tasks") },
  // v1.4.14 (#211): de quiz die nu aan de beurt is: startscherm en invulstand; een afgeronde quiz toont het resultaat.
  { name: "quiz-start", role: "leerling-halverwege", path: currentQuizHref, key: true },
  {
    name: "quiz-invulstand", role: "leerling-halverwege", path: currentQuizHref, key: true,
    prepare: async (page) => {
      await page.locator(".quiz-start-button").click();
      await page.locator(".quiz-option").first().click();
    },
  },
  {
    // Vanaf vraag 2 staan er twee knoppen.
    name: "quiz-tweede-vraag", role: "leerling-halverwege", path: currentQuizHref,
    prepare: async (page) => {
      await page.locator(".quiz-start-button").click();
      await page.locator(".quiz-option").first().click();
      await page.getByRole("button", { name: "Volgende vraag" }).click();
      await page.getByRole("button", { name: "Vorige vraag" }).waitFor();
    },
  },
  { name: "quiz-resultaat", role: "leerling-halverwege", path: doneQuizHref },
  // v1.4.15 (#212): profiel van een klasgenoot en de uitleg van een behaalde trofee.
  { name: "klasgenoot-profiel", role: "leerling", path: classmateHref },
  {
    name: "trofee-uitleg", role: "leerling", path: "/learn/profile", viewportOnly: true,
    prepare: async (page) => {
      await page.locator(".profile-trophy[data-earned] .profile-trophy-button").first().click();
      await page.getByRole("dialog").waitFor();
    },
  },
  // v1.4.16 (#213): "Altijd" met volledig podium, tabel 4-10 en de eigen rij van de leerling halverwege.
  { name: "scorebord-altijd", role: "leerling-halverwege", path: "/learn/leaderboard?periode=all", key: true },
  // v1.4.18 (#214): klasboek van de leraar met de les van vandaag, en het paneel Aanwezigheid opnemen.
  { name: "leraar-klasboek-vandaag", role: "leraar", path: "/admin/klasboek", prepare: openTodayClass },
  {
    name: "aanwezigheid-opnemen", role: "leraar", path: "/admin/klasboek", viewportOnly: true, key: true,
    prepare: async (page) => {
      await openTodayClass(page);
      await page.locator(".classbook-today .primary-action").first().click();
      await page.getByRole("dialog").waitFor();
    },
  },
  { name: "pagina-niet-gevonden", role: "leerling", path: "/bestaat-niet", status: 404 },
  { name: "ongeldige-link", role: "publiek", path: "/auth/activate?token=ongeldig" },
  {
    name: "aanmelden-fout", role: "publiek", path: "/login", viewportOnly: true,
    prepare: async (page) => {
      // v1.4.19: an address that does not exist, so no real account is slowed down.
      await page.locator("#email").fill("niemand@example.test");
      await page.locator("#password").fill("niet-het-goede-wachtwoord");
      await page.locator('form button[type="submit"]').click();
      await page.locator(".k-auth-alert").waitFor();
    },
  },
  { name: "wachtwoord-vergeten", role: "publiek", path: "/auth/forgot-password" },
  { name: "privacy", role: "publiek", path: "/privacy" },
  // v1.4.35 (#216): startpagina van de platformbeheerder.
  { name: "platform-start", role: "platformbeheerder", path: "/platform", key: true },
  { name: "platform-scholen", role: "platformbeheerder", path: "/organizations" },
  // v1.4.36 (#216): wachtrij meldingen in de Kademe-stijl.
  { name: "wachtrij-meldingen", role: "platformbeheerder", path: "/feedback?status=open", key: true },
  // v1.4.31 (#216): de bevestiging om een school te verwijderen, met de juiste naam ingetypt.
  {
    name: "school-verwijderen", role: "platformbeheerder", path: "/organizations", viewportOnly: true,
    prepare: async (page) => {
      const summary = page.locator('summary[aria-label^="Meer acties voor"], summary[aria-label^="Diğer işlemler"]').first();
      const schoolName = (await summary.getAttribute("aria-label"))!.replace(/^(Meer acties voor|Diğer işlemler:) /, "");
      await summary.click();
      await page.locator(".k-more-menu-danger button").first().click();
      await page.getByRole("dialog").locator('input[name="name"]').fill(schoolName);
      await page.getByRole("dialog").locator(".organization-confirm-hint .k-status").waitFor();
    },
  },
  // v1.4.21 (#215): beheer deel 2.
  { name: "klassen", role: "schoolbeheerder", path: "/admin/teams", key: true },
  { name: "klasdetail", role: "schoolbeheerder", path: firstClassHref, key: true },
  { name: "persoon", role: "schoolbeheerder", path: firstLearnerHref, key: true },
  // v1.4.25 (#215d): de eerste klasbadge met houders.
  {
    name: "klasbadge-detail", role: "leraar", key: true,
    path: async (page) => {
      await page.goto("/admin/badges");
      const href = await page.locator('main a[href^="/admin/badges/"]').first().getAttribute("href");
      if (!href) throw new Error("No class badge found.");
      return href;
    },
  },
  // v1.4.24 (#215c): nieuwe cursus en de kop van een cursus in beheer.
  { name: "nieuwe-cursus", role: "schoolbeheerder", path: "/admin/courses/new", key: true },
  { name: "cursus-beheer", role: "schoolbeheerder", path: adminCourseSubpage("") },
  // v1.4.22 (#215c): cursusvoortgang en toewijzen.
  { name: "cursusvoortgang", role: "schoolbeheerder", path: adminCourseSubpage("progress"), key: true },
  {
    name: "cursus-toewijzen", role: "schoolbeheerder", path: adminCourseSubpage("assignments"),
    prepare: async (page) => {
      await page.locator(".assignment-class").first().waitFor();
      await page.locator(".assignment-list li").first().waitFor();
    },
  },
];

export type VisualCombo = {
  name: string;
  theme: "gece" | "lacivert" | "mor";
  mode: "light" | "dark";
  language: "nl" | "tr";
  width: number;
  /** Alleen voor sleutelpagina's. */
  keyOnly?: boolean;
};

const desktop = 1280;
const phone = 390;

export const visualCombos: VisualCombo[] = [
  { name: "gece-licht-nl-desktop", theme: "gece", mode: "light", language: "nl", width: desktop },
  { name: "gece-donker-nl-desktop", theme: "gece", mode: "dark", language: "nl", width: desktop },
  { name: "gece-licht-nl-telefoon", theme: "gece", mode: "light", language: "nl", width: phone },
  { name: "lacivert-licht-nl-desktop", theme: "lacivert", mode: "light", language: "nl", width: desktop, keyOnly: true },
  { name: "lacivert-donker-tr-telefoon", theme: "lacivert", mode: "dark", language: "tr", width: phone, keyOnly: true },
  { name: "mor-licht-tr-desktop", theme: "mor", mode: "light", language: "tr", width: desktop, keyOnly: true },
  { name: "mor-donker-nl-desktop", theme: "mor", mode: "dark", language: "nl", width: desktop, keyOnly: true },
];
