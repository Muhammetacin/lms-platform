// Website van Kademe (docs/website.md): schrijft website/app.generated.css uit de CSS van de app.
// Zo gebruikt de website letterlijk dezelfde onderdelen; een wijziging in de app komt bij de volgende
// bouw vanzelf mee. Het bestand staat niet in git en wordt gemaakt door `pnpm website:build`.
//
// - Alleen regels waarvan alle klassen in de website voorkomen, blijven over.
// - Alles komt onder .k (de website) te staan, zodat de indeling van de website er makkelijk op verder bouwt.
// - In .app (de telefoon op de pagina) gelden de regels voor een scherm van 390 x 844, ook op een breed scherm.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
// postcss komt mee met Next.js.
const postcss = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("postcss");

// Zelfde volgorde als in de app: eerst de gedeelde stijlen, dan die van de pagina's.
const stylesheets = [
  "app/tokens.generated.css", "app/globals.css", "app/kademe-ui.css", "app/auth-shell.css", "app/themes.css",
  "components/quiz.css", "app/learn/courses.css", "app/classbook-shared.css", "app/admin/klasboek/classbook.css",
  "app/learn/klasboek/klasboek.css", "app/learn/leaderboard/leaderboard.css", "app/learn/profile.css",
  "app/learn/learner-trophies.css", "app/admin/reports/reports.css", "app/admin/ai/ai-settings.css",
];
const sharedComponents = ["brand-logo.ts", "course-builder-select.ts", "interface-language.tsx", "kademe-ui.ts", "ui-icon.ts"];
const phone = { width: 390, height: 844 };

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return ["out", "node_modules", ".next"].includes(entry.name) ? [] : sources(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

const code = [...sources(join(root, "website")), ...sharedComponents.map((name) => join(root, "src/components", name))]
  .map((path) => readFileSync(path, "utf8")).join("\n");
const layoutCss = readFileSync(join(root, "website/website.css"), "utf8");
const usedWords = new Set(code.match(/[A-Za-z][\w-]*/g));

/** Splitst op komma's buiten haakjes. */
function splitList(value) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const character of value) {
    if ("([{".includes(character)) depth++;
    if (")]}".includes(character)) depth--;
    if (character === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else current += character;
  }
  return [...parts, current].map((part) => part.trim());
}

const pixels = (value) => parseFloat(value) * (/em$/.test(value) ? 16 : 1);

function matchesPhone(query) {
  return splitList(query).some((part) => [...part.matchAll(/\(([^()]*width[^()]*)\)/g)].every(([, condition]) => {
    const text = condition.replace(/\s/g, "");
    const plain = /^(min|max)-width:(.+)$/.exec(text);
    if (plain) return plain[1] === "min" ? phone.width >= pixels(plain[2]) : phone.width <= pixels(plain[2]);
    const range = /^width(>=|<=|>|<)(.+)$/.exec(text);
    if (range) {
      const limit = pixels(range[2]);
      return { ">=": phone.width >= limit, "<=": phone.width <= limit, ">": phone.width > limit, "<": phone.width < limit }[range[1]];
    }
    throw new Error(`Onbekende media query in de CSS van de app: ${query}`);
  }));
}

const withoutWidth = (query) => query.replace(/\s*(and\s*)?\([^()]*width[^()]*\)(\s*and)?/g, "").replace(/^(screen|only|and)\b/g, "").trim();

function isUsed(selector) {
  if (/data-theme="?(lacivert|mor)|data-theme-mode="?dark|data-menu-open|data-celebrate/.test(selector)) return false;
  const check = (part) => {
    const rest = part.replace(/:(?:is|where)\(((?:[^()]|\([^()]*\))*)\)/g, (_, list) => (splitList(list).some(check) ? "" : ".__unused"));
    return [...rest.matchAll(/\.(-?[_A-Za-z][\w-]*)/g)].every(([, name]) => usedWords.has(name));
  };
  return check(selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, ""));
}

/** Een knop of kop op de website die er in de app als link of als ander kopniveau uitziet. */
function alias(selector) {
  return selector
    .replace(/(^|[\s>+~(,])(h[123])(?![\w-])/g, "$1:is($2,:where(.as-$2))")
    .replace(/\.ranking-segment a/g, ".ranking-segment :is(a,button)")
    .replace(/(\.ranking-segment [^ ]*|\.k-filter-button)\[aria-current="?page"?\]/g, "$1:is([aria-current=page],[aria-pressed=true])");
}

const documentRoot = /^(html(\[[^\]]*\])*|:root(\[[^\]]*\])*|body)(?=$|[\s>:.[])/;

function scope(selector, container) {
  let rest = alias(selector);
  let specific = false;
  while (documentRoot.test(rest)) {
    if (/^(:root|html\[)/.test(rest)) specific = true;
    rest = rest.replace(documentRoot, "").replace(/^\s*>?\s*/, "");
  }
  if (!rest) return container;
  return specific ? `${container} ${rest}` : `:where(${container}) ${rest}`;
}

function outsidePhone(selector) {
  const pseudo = selector.search(/::[\w-]+$/);
  const guard = ":where(:not(.app,.app *))";
  return pseudo < 0 ? selector + guard : selector.slice(0, pseudo) + guard + selector.slice(pseudo);
}

const viewportUnit = /(-?[\d.]+)(?:d|s|l)?v([wh])\b/g;
const toPhonePixels = (value) => value.replace(viewportUnit, (_, amount, axis) => `${((amount * (axis === "w" ? phone.width : phone.height)) / 100).toFixed(1)}px`);

function addRule(rule, context, target) {
  const selectors = splitList(rule.selector).filter(isUsed);
  if (selectors.length === 0) return;
  const copy = rule.clone();
  if (context === "phone") {
    copy.selector = selectors.map((selector) => scope(selector, ".app")).join(",");
    copy.walkDecls((declaration) => { declaration.value = toPhonePixels(declaration.value); });
  } else {
    copy.selector = selectors.map((selector) => (context === "page" ? outsidePhone(scope(selector, ".k")) : scope(selector, ".k"))).join(",");
  }
  target.append(copy);
  if (context !== "all") return;
  const viewport = rule.nodes.filter((node) => node.type === "decl" && node.value.search(viewportUnit) >= 0);
  if (viewport.length === 0) return;
  const inPhone = rule.clone({ nodes: [], selector: selectors.map((selector) => scope(selector, ".app")).join(",") });
  for (const declaration of viewport) inPhone.append(declaration.clone({ value: toPhonePixels(declaration.value) }));
  target.append(inPhone);
}

function addGroup(node, name, params, context, target) {
  const group = postcss.atRule({ name, params });
  copyRules(node, context, group);
  if (group.nodes?.length) target.append(group);
}

function copyRules(container, context, target) {
  container.each((node) => {
    if (node.type === "rule") addRule(node, context, target);
    if (node.type !== "atrule") return;
    if (node.name === "media") {
      if (/print|dark/.test(node.params)) return;
      if (!/width/.test(node.params)) {
        addGroup(node, "media", node.params, context, target);
        return;
      }
      if (matchesPhone(node.params)) {
        const rest = withoutWidth(node.params);
        if (rest) addGroup(node, "media", rest, "phone", target);
        else copyRules(node, "phone", target);
      }
      addGroup(node, "media", node.params, "page", target);
    } else if (["supports", "layer", "container"].includes(node.name)) {
      addGroup(node, node.name, node.params, context, target);
    } else if (node.name === "keyframes" && usedWords.has(node.params)) {
      target.append(node.clone());
    }
  });
}

const output = postcss.root();
for (const name of stylesheets) copyRules(postcss.parse(readFileSync(join(root, "src", name), "utf8")), "all", output);
output.walkComments((comment) => { comment.remove(); });

// Variabelen die niemand gebruikt, gaan weg (herhaald, want variabelen verwijzen naar elkaar).
for (let removed = true; removed;) {
  removed = false;
  const text = output.toString() + layoutCss + code;
  output.walkDecls(/^--/, (declaration) => {
    if (text.includes(`var(${declaration.prop}`)) return;
    declaration.remove();
    removed = true;
  });
}
output.walkRules((rule) => { if (rule.nodes.length === 0) rule.remove(); });

const css = `/* Gemaakt door scripts/generate-website-css.mjs uit de CSS van de app. Niet met de hand wijzigen. */\n${output.toString().trim()}\n`;
writeFileSync(join(root, "website/app.generated.css"), css);
console.log(`Wrote website/app.generated.css (${Math.round(css.length / 1024)} KB)`);
