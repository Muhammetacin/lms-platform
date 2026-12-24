import { findLayoutProblems } from "../visual/support/layout.ts";
import { visualPages } from "../visual/support/pages.ts";
import { expect, signedInAs, test } from "./support/browser-test.ts";

/** Elke pagina opent zonder fouten en zonder dat er iets opzij uitsteekt of wegvalt. Het beeld gaat mee in het rapport. */
for (const screen of visualPages) {
  test.describe(screen.name, () => {
    test.use({ storageState: signedInAs(screen.role) });

    test("opent goed", async ({ page }, testInfo) => {
      const path = typeof screen.path === "string" ? screen.path : await screen.path(page);
      const response = await page.goto(path, { waitUntil: "networkidle" });
      if (screen.status) expect(response?.status(), `${path} answers`).toBe(screen.status);
      else expect(response?.status(), `${path} answers`).toBeLessThan(400);
      if (screen.prepare) await screen.prepare(page);
      await page.evaluate(() => document.fonts.ready);
      await testInfo.attach(screen.name, { body: await page.screenshot({ type: "jpeg", quality: 70 }), contentType: "image/jpeg" });
      // Aanraakmaten (target) meet tests/visual/mobile.spec.ts al.
      expect((await findLayoutProblems(page)).filter(({ kind }) => kind !== "target")).toEqual([]);
    });
  });
}
