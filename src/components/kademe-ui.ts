import { createElement as h, type ReactNode } from "react";
import { interfaceNumber, interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import { UiIcon, type UiIconName } from "./ui-icon.ts";

/**
 * Kademe 2.0 (v1.4.9): gedeelde onderdelen uit de designtafel ("PR 0"). Elk paginagroep-ticket bouwt
 * hiermee, zodat elke pagina dezelfde maten, toestanden en toegankelijkheid heeft. Stijlen staan in
 * src/app/kademe-ui.css. Regels: status altijd icoon + woord, een nul blijft neutraal, een medaille
 * heeft altijd een donkere omtrek en de graad als woord, voortgang staat er altijd als tekst bij.
 */

type Text = ReturnType<typeof interfaceText>;
const cx = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(" ");

/* ---------- PageHeader ---------- */

export function KPageHeader({
  title,
  eyebrow,
  description,
  actions,
  titleId,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Hoogstens één primaire en één secundaire actie. */
  actions?: ReactNode;
  titleId?: string;
}) {
  return h("header", { className: "k-page-header" },
    h("div", { className: "k-page-header-text" },
      eyebrow ? h("p", { className: "k-eyebrow" }, eyebrow) : null,
      h("h1", { id: titleId }, title),
      description ? h("p", { className: "k-page-header-description" }, description) : null,
    ),
    actions ? h("div", { className: "k-page-header-actions" }, actions) : null,
  );
}

/* ---------- Toestandkaart ---------- */

export type StateIllustration = "empty" | "error" | "not-found" | "link" | "locked" | "off";

const illustrationShapes: Record<StateIllustration, ReactNode[]> = {
  empty: [
    h("path", { key: "a", d: "M20 52l40-16 40 16-40 16z" }),
    h("path", { key: "b", d: "M20 52v36l40 16 40-16V52M60 68v36" }),
    h("path", { key: "c", className: "k-illustration-soft", d: "M20 52l-8 14 40 16 8-14M100 52l8 14-40 16-8-14" }),
    h("path", { key: "d", className: "k-illustration-accent", d: "M60 10l3.5 7 7.7 1.1-5.6 5.4 1.3 7.6L60 27.5l-6.9 3.6 1.3-7.6-5.6-5.4 7.7-1.1z" }),
  ],
  error: [
    h("path", { key: "a", d: "M60 18l46 80H14z" }),
    h("path", { key: "b", d: "M60 50v22M60 84h.01" }),
    h("path", { key: "c", className: "k-illustration-soft", d: "M24 108h72" }),
  ],
  "not-found": [
    h("path", { key: "a", d: "M60 24v80M44 104h32" }),
    h("path", { key: "b", d: "M30 32h50l10 10-10 10H30z" }),
    h("path", { key: "c", d: "M90 60H40l-10 10 10 10h50z" }),
    h("path", { key: "d", className: "k-illustration-soft", d: "M52 40h18M52 70h26" }),
    h("circle", { key: "e", className: "k-illustration-accent", cx: 98, cy: 22, r: 10 }),
  ],
  link: [
    h("path", { key: "a", d: "M50 70l-10 10a12 12 0 0 1-17-17l10-10" }),
    h("path", { key: "b", d: "M70 50l10-10a12 12 0 0 0-17-17L53 33" }),
    h("path", { key: "c", className: "k-illustration-soft", d: "M46 52l-6-4M52 46l-4-6M68 74l6 4M74 68l4 6" }),
    h("circle", { key: "d", className: "k-illustration-accent", cx: 88, cy: 88, r: 18 }),
    h("path", { key: "e", d: "M88 79v9l6 4" }),
  ],
  locked: [
    h("path", { key: "a", d: "M24 28h44a8 8 0 0 1 8 8v60H32a8 8 0 0 1-8-8z" }),
    h("path", { key: "b", d: "M24 88a8 8 0 0 1 8-8h44" }),
    h("path", { key: "c", className: "k-illustration-soft", d: "M36 44h26M36 56h18" }),
    h("rect", { key: "d", className: "k-illustration-accent", x: 72, y: 66, width: 32, height: 26, rx: 6 }),
    h("path", { key: "e", d: "M78 66v-6a10 10 0 0 1 20 0v6M88 76v6" }),
  ],
  off: [
    h("path", { key: "a", d: "M36 30h48v26a24 24 0 0 1-48 0z" }),
    h("path", { key: "b", d: "M36 38H22v8a14 14 0 0 0 14 14M84 38h14v8a14 14 0 0 1-14 14M60 80v14M44 102h32" }),
    h("path", { key: "c", className: "k-illustration-soft", d: "M18 18l84 84" }),
  ],
};

/** Lijnillustratie van 120px; decoratief, de kop zegt wat er aan de hand is. */
export function KIllustration({ kind }: { kind: StateIllustration }) {
  return h("svg", {
    className: "k-illustration", viewBox: "0 0 120 120", width: 120, height: 120, fill: "none",
    "aria-hidden": true, focusable: false, "data-kind": kind,
  }, ...illustrationShapes[kind]);
}

export function KStateCard({
  illustration,
  title,
  text,
  action,
  help,
  headingLevel = 2,
  titleId,
  className,
  role,
}: {
  illustration: StateIllustration;
  title: ReactNode;
  text: ReactNode;
  /** Eén knop. */
  action?: ReactNode;
  /** Hulpzin, zoals "Vraag het aan je leraar of schoolbeheerder." */
  help?: ReactNode;
  headingLevel?: 1 | 2 | 3;
  titleId?: string;
  /** Extra klasse, bv. om de toestand in een test terug te vinden. */
  className?: string;
  /** "alert" voor een foutmelding die direct voorgelezen moet worden. */
  role?: "alert" | "status";
}) {
  return h("section", { className: cx("k-state-card", className), "aria-labelledby": titleId, role },
    h(KIllustration, { kind: illustration }),
    h(`h${headingLevel}`, { id: titleId, className: "k-state-card-title" }, title),
    h("p", { className: "k-state-card-text" }, text),
    action ? h("div", { className: "k-state-card-action" }, action) : null,
    help ? h("p", { className: "k-state-card-help" }, help) : null,
  );
}

/* ---------- Voortgang ---------- */

export function progressText(done: number, total: number, language: InterfaceLanguage) {
  const { format } = interfaceNumber(language);
  return interfaceText(language)(`${format(done)} van ${format(total)}`, `${format(total)} içinden ${format(done)}`);
}

/** Balk van 8px met rand, en de tekst "4 van 6" ernaast. Nul blijft neutraal. */
export function KProgressBar({
  done,
  total,
  label,
  text,
  language,
}: {
  done: number;
  total: number;
  /** Toegankelijke naam, bv. "Afgeronde lessen". */
  label: string;
  /** Eigen tekst; standaard "4 van 6". */
  text?: string;
  language: InterfaceLanguage;
}) {
  const safeTotal = Math.max(0, total);
  const safeDone = Math.min(Math.max(0, done), safeTotal);
  const percent = safeTotal === 0 ? 0 : Math.round((safeDone / safeTotal) * 100);
  const valueText = text ?? progressText(safeDone, safeTotal, language);
  return h("div", { className: "k-progress", "data-state": safeDone === 0 ? "empty" : safeDone === safeTotal ? "done" : "busy" },
    h("div", {
      className: "k-progress-track", role: "progressbar", "aria-label": label,
      "aria-valuemin": 0, "aria-valuemax": safeTotal, "aria-valuenow": safeDone, "aria-valuetext": valueText,
    }, h("span", { className: "k-progress-fill", style: { width: `${percent}%` } })),
    h("span", { className: "k-progress-text", "aria-hidden": true }, valueText),
  );
}

/* ---------- Statuslabel ---------- */

export type KStatus = "done" | "now" | "waiting" | "warning" | "error" | "info" | "locked" | "todo";

const statusIcons: Record<KStatus, UiIconName> = {
  done: "checkCircle", now: "play", waiting: "clock", warning: "alert", error: "close", info: "info", locked: "lock", todo: "target",
};

/** Status als icoon + woord, nooit alleen kleur. */
export function KStatusText({ status, children, icon }: { status: KStatus; children?: ReactNode; /** Ander icoon dan het standaardicoon van de status (bv. ster bij Feest). */ icon?: UiIconName }) {
  return h("span", { className: "k-status", "data-status": status }, h(UiIcon, { name: icon ?? statusIcons[status] }), h("span", null, children));
}

/* ---------- Avatar (v1.4.21) ---------- */

const avatarColors = ["#C8553D", "#2F6FB5", "#2E7D5B", "#7A4E2D", "#6D4BA8", "#1F7A80", "#A8710F", "#A8344F"] as const;

/** Initialen van een naam (hoogstens twee letters). */
export function initialsFor(name: string) {
  // Alleen woorden die met een letter of cijfer beginnen ("Brugklas · 12-13" wordt "B1", niet "B·").
  const words = name.trim().split(/\s+/u).filter((part) => /^[\p{L}\p{N}]/u.test(part));
  return words.slice(0, 2).map((part) => [...part][0] ?? "").join("").toLocaleUpperCase("nl-BE") || "?";
}

/** Vaste kleur per persoon of klas (uit de naam, zodat de kleur na een nieuwe seed of import gelijk blijft), wit op een kleur uit het cursusbeeldpalet (contrast >= 4.5:1). */
export function avatarColorFor(seed: string) {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  return avatarColors[hash % avatarColors.length]!;
}

export function KAvatar({ name, seed, size = 40, shape = "circle" }: { name: string; /** Standaard de naam. */ seed?: string; size?: 32 | 40 | 56 | 72; shape?: "circle" | "tile" }) {
  return h("span", {
    className: "k-avatar", "data-size": size, "data-shape": shape, "aria-hidden": true,
    style: { backgroundColor: avatarColorFor(seed ?? name) },
  }, initialsFor(name));
}

/* ---------- Kruimelpad (v1.4.21) ---------- */

export function KCrumbs({ label, items }: { label: string; items: Array<{ label: ReactNode; href?: string }> }) {
  return h("nav", { className: "k-crumbs", "aria-label": label },
    h("ol", null, ...items.map((item, index) => h("li", { key: index },
      item.href ? h("a", { href: item.href }, item.label) : h("span", { "aria-current": "page" }, item.label),
      index < items.length - 1 ? h(UiIcon, { name: "next" }) : null))));
}

/* ---------- Filterknoppen (v1.4.21) ---------- */

/** Een rij filterknoppen boven een lijst; de gekozen knop heeft aria-pressed. */
export function KFilterBar({ label, options, value, onChange }: {
  label: string;
  options: Array<{ value: string; label: ReactNode; count?: number }>;
  value: string;
  onChange(value: string): void;
}) {
  return h("div", { className: "k-filter-bar", role: "group", "aria-label": label },
    ...options.map((option) => h("button", {
      key: option.value, type: "button", className: "k-filter-button", "aria-pressed": option.value === value,
      onClick: () => onChange(option.value),
    }, option.label, option.count === undefined ? null : h("span", { className: "k-filter-count" }, option.count))));
}

/* ---------- Tegels ---------- */

export function KIconTile({ icon, tone = "primary", size = 56 }: { icon: UiIconName; tone?: "primary" | "accent" | "neutral" | "success"; size?: 40 | 56 }) {
  return h("span", { className: "k-icon-tile", "data-tone": tone, "data-size": size, "aria-hidden": true }, h(UiIcon, { name: icon }));
}

/** Kalendertegel met vinkje (weken op rij). */
export function KWeekTile() {
  return h("span", { className: "k-icon-tile k-week-tile", "data-tone": "accent", "data-size": 56, "aria-hidden": true },
    h(UiIcon, { name: "calendar" }), h("span", { className: "k-week-tile-check" }, h(UiIcon, { name: "check" })));
}

/** Visueel links, groot getal, label. Een nul wordt grijs, nooit rood. */
export function KStatTile({
  visual,
  value,
  label,
  hint,
  neutral,
}: {
  visual: ReactNode;
  value: ReactNode;
  label: ReactNode;
  hint?: ReactNode;
  neutral?: boolean;
}) {
  return h("div", { className: cx("k-stat-tile", neutral && "is-neutral") },
    h("div", { className: "k-stat-tile-visual" }, visual),
    h("div", { className: "k-stat-tile-text" },
      h("p", { className: "k-stat-tile-value" }, value),
      h("p", { className: "k-stat-tile-label" }, label),
      hint ? h("p", { className: "k-stat-tile-hint" }, hint) : null,
    ),
  );
}

/* ---------- Beloningen ---------- */

export type MedalGrade = "bronze" | "silver" | "gold" | "platinum";
export type MedalShape = "hex" | "shield" | "circle";

export function medalGradeName(grade: MedalGrade, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return { bronze: t("Brons", "Bronz"), silver: t("Zilver", "Gümüş"), gold: t("Goud", "Altın"), platinum: t("Platina", "Platin") }[grade];
}

const medalPaths: Record<MedalShape, string> = {
  hex: "M32 3l25 14.5v29L32 61 7 46.5v-29z",
  shield: "M32 3l25 8v19c0 15-11 26-25 31C18 56 7 45 7 30V11z",
  circle: "M32 4a28 28 0 1 0 0 56 28 28 0 0 0 0-56z",
};

/** Trofee (zeshoek), klasbadge (schild) of medaille (cirkel). Decoratief: de naam en graad staan ernaast. */
export function KMedal({ shape, grade, icon, earned = true, size = 56 }: { shape: MedalShape; grade: MedalGrade; icon: UiIconName; earned?: boolean; size?: number }) {
  return h("span", { className: "k-medal", "data-shape": shape, "data-grade": grade, "data-earned": earned ? "true" : "false", style: { width: size, height: size }, "aria-hidden": true },
    h("svg", { viewBox: "0 0 64 64", width: size, height: size, focusable: false },
      h("path", { className: "k-medal-shape", d: medalPaths[shape] })),
    h("span", { className: "k-medal-icon" }, h(UiIcon, { name: earned ? icon : "lock" })),
  );
}

/** Medaille met naam, graad als woord en een regel eronder ("van juf Elif Kaya"). */
export function KMedalItem({
  shape,
  grade,
  icon,
  name,
  detail,
  earned = true,
  size = 56,
  language,
}: {
  shape: MedalShape;
  grade: MedalGrade;
  icon: UiIconName;
  name: ReactNode;
  detail?: ReactNode;
  earned?: boolean;
  size?: number;
  language: InterfaceLanguage;
}) {
  const t = interfaceText(language);
  return h("figure", { className: "k-medal-item", "data-earned": earned ? "true" : "false" },
    h(KMedal, { shape, grade, icon, earned, size }),
    h("figcaption", null,
      h("span", { className: "k-medal-item-name" }, name),
      h("span", { className: "k-medal-item-grade" }, earned ? medalGradeName(grade, language) : t(`Nog niet behaald · ${medalGradeName(grade, language)}`, `Henüz kazanılmadı · ${medalGradeName(grade, language)}`)),
      detail ? h("span", { className: "k-medal-item-detail" }, detail) : null,
    ),
  );
}

/** Levelring: cirkel met het levelnummer en de voortgang naar het volgende level. */
export function KLevelRing({ level, progress, size = 56, language }: { level: number; progress: number; size?: 56 | 96 | 140; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const stroke = size >= 96 ? 8 : 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const share = Math.min(1, Math.max(0, progress));
  return h("span", {
    className: "k-level-ring", role: "img", style: { width: size, height: size }, "data-size": size,
    "aria-label": t(`Level ${format(level)}, ${Math.floor(share * 100)}% naar het volgende level`, `Seviye ${format(level)}, sonraki seviyeye %${Math.floor(share * 100)}`),
  },
    h("svg", { viewBox: `0 0 ${size} ${size}`, width: size, height: size, "aria-hidden": true, focusable: false },
      h("circle", { className: "k-level-ring-track", cx: size / 2, cy: size / 2, r: radius, strokeWidth: stroke, fill: "none" }),
      h("circle", {
        className: "k-level-ring-fill", cx: size / 2, cy: size / 2, r: radius, strokeWidth: stroke, fill: "none",
        strokeDasharray: `${(circumference * share).toFixed(2)} ${circumference.toFixed(2)}`, strokeLinecap: "round",
        transform: `rotate(-90 ${size / 2} ${size / 2})`,
      })),
    h("span", { className: "k-level-ring-number", "aria-hidden": true }, format(level)),
  );
}

/** Scorering (resultaatscherm): "7/8" in een ring. */
export function KScoreRing({ score, total, size = 112, passed, language }: { score: number; total: number; size?: 112 | 140; passed: boolean; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const share = total === 0 ? 0 : Math.min(1, Math.max(0, score / total));
  return h("span", {
    className: "k-score-ring", role: "img", "data-passed": passed ? "true" : "false", style: { width: size, height: size },
    "aria-label": t(`${format(score)} van ${format(total)} goed`, `${format(total)} sorudan ${format(score)} doğru`),
  },
    h("svg", { viewBox: `0 0 ${size} ${size}`, width: size, height: size, "aria-hidden": true, focusable: false },
      h("circle", { className: "k-level-ring-track", cx: size / 2, cy: size / 2, r: radius, strokeWidth: stroke, fill: "none" }),
      h("circle", {
        className: "k-score-ring-fill", cx: size / 2, cy: size / 2, r: radius, strokeWidth: stroke, fill: "none",
        strokeDasharray: `${(circumference * share).toFixed(2)} ${circumference.toFixed(2)}`, strokeLinecap: "round",
        transform: `rotate(-90 ${size / 2} ${size / 2})`,
      })),
    h("span", { className: "k-score-ring-number", "aria-hidden": true }, `${format(score)}/${format(total)}`),
  );
}

/** Voortgangsring (cursuskop): "4/6" in een ring, met "4 van 6 lessen af" als tekstalternatief. */
export function KProgressRing({ done, total, size = 96, language }: { done: number; total: number; size?: 56 | 96; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const stroke = size >= 96 ? 8 : 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const share = total === 0 ? 0 : Math.min(1, Math.max(0, done / total));
  return h("span", {
    className: "k-score-ring k-progress-ring", role: "img", "data-passed": "true", "data-size": size, style: { width: size, height: size },
    "aria-label": t(`${format(done)} van ${format(total)} lessen af`, `${format(total)} dersten ${format(done)} tanesi bitti`),
  },
    h("svg", { viewBox: `0 0 ${size} ${size}`, width: size, height: size, "aria-hidden": true, focusable: false },
      h("circle", { className: "k-level-ring-track", cx: size / 2, cy: size / 2, r: radius, strokeWidth: stroke, fill: "none" }),
      h("circle", {
        className: "k-score-ring-fill", cx: size / 2, cy: size / 2, r: radius, strokeWidth: stroke, fill: "none",
        strokeDasharray: `${(circumference * share).toFixed(2)} ${circumference.toFixed(2)}`, strokeLinecap: "round",
        transform: `rotate(-90 ${size / 2} ${size / 2})`,
      })),
    h("span", { className: "k-score-ring-number", "aria-hidden": true }, `${format(done)}/${format(total)}`),
  );
}

/** Chip zoals "+25 XP" of "Nieuwe trofee". */
export function KChip({ icon, children, tone = "neutral" }: { icon?: UiIconName; children: ReactNode; tone?: "neutral" | "accent" | "success" }) {
  return h("span", { className: "k-chip", "data-tone": tone }, icon ? h(UiIcon, { name: icon }) : null, h("span", null, children));
}

/* ---------- Cursuskaart ---------- */

export type CourseCardState = "new" | "busy" | "done" | "enrolled";

export function KCourseCard({
  cover,
  title,
  href,
  meta,
  state,
  progress,
  action,
  award,
  detail,
  headingLevel = 3,
  language,
}: {
  cover: ReactNode;
  title: string;
  href: string;
  /** Kleine regels met icoon: aantal lessen, quizzen, beloning. */
  meta?: Array<{ icon: UiIconName; label: ReactNode }>;
  state: CourseCardState;
  progress?: { done: number; total: number };
  /** Eén knop of link (wordt boven het uitgerekte tikvlak gelegd). */
  action?: ReactNode;
  /** Bij afgerond: medaille met vinkje. */
  award?: ReactNode;
  /** Eén korte regel onder de status, zoals de volgende les. */
  detail?: ReactNode;
  headingLevel?: 2 | 3;
  language: InterfaceLanguage;
}) {
  const t = interfaceText(language);
  const stateLabel: Record<CourseCardState, ReactNode> = {
    new: h(KStatusText, { status: "todo" }, t("Nieuw", "Yeni")),
    busy: h(KStatusText, { status: "now" }, t("Bezig", "Devam ediyor")),
    done: h(KStatusText, { status: "done" }, t("Afgerond", "Tamamlandı")),
    enrolled: h(KStatusText, { status: "info" }, t("Ingeschreven", "Kayıtlı")),
  };
  return h("article", { className: "k-course-card", "data-state": state },
    h("div", { className: "k-course-card-cover" }, cover, award ? h("span", { className: "k-course-card-award" }, award) : null),
    h("div", { className: "k-course-card-body" },
      h(`h${headingLevel}`, { className: "k-course-card-title" }, h("a", { href, className: "k-stretched-link" }, title)),
      meta?.length ? h("ul", { className: "k-course-card-meta" },
        ...meta.map((item, index) => h("li", { key: index }, h(UiIcon, { name: item.icon }), h("span", null, item.label)))) : null,
      h("div", { className: "k-course-card-state" }, stateLabel[state]),
      detail ? h("p", { className: "k-course-card-detail" }, detail) : null,
      progress && progress.total > 0
        ? h(KProgressBar, {
          done: progress.done, total: progress.total, label: t("Afgeronde lessen", "Tamamlanan dersler"), language,
          text: interfaceText(language)(`${interfaceNumber(language).format(Math.min(progress.done, progress.total))} van ${interfaceNumber(language).format(progress.total)} lessen afgerond`, `${interfaceNumber(language).format(progress.total)} dersten ${interfaceNumber(language).format(Math.min(progress.done, progress.total))} tanesi tamamlandı`),
        })
        : null,
      action ? h("div", { className: "k-course-card-action" }, action) : null,
    ),
  );
}

/* ---------- Lesregel ---------- */

export type LessonRowStatus = "done" | "now" | "waiting" | "todo" | "locked";

export function lessonStatusLabel(status: LessonRowStatus, t: Text) {
  return {
    done: t("Klaar", "Bitti"),
    now: t("Nu", "Şimdi"),
    waiting: t("Wacht op nakijken", "Değerlendirme bekliyor"),
    todo: t("Nog te doen", "Yapılacak"),
    locked: t("Nog niet open", "Henüz açık değil"),
  }[status];
}

/** 64px hoog: icoontegel 40, titel, type + XP als tekst, status icoon + woord. */
export function KLessonRow({
  number,
  icon,
  title,
  href,
  typeLabel,
  xp,
  status,
  language,
}: {
  number: number;
  icon: UiIconName;
  title: string;
  href?: string;
  typeLabel: ReactNode;
  xp?: number;
  status: LessonRowStatus;
  language: InterfaceLanguage;
}) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const statusKind: Record<LessonRowStatus, KStatus> = { done: "done", now: "now", waiting: "waiting", todo: "todo", locked: "locked" };
  return h("li", { className: "k-lesson-row", "data-status": status, "aria-current": status === "now" ? "step" : undefined },
    h("span", { className: "k-lesson-row-icon", "aria-hidden": true }, h(UiIcon, { name: icon })),
    h("div", { className: "k-lesson-row-text" },
      h("p", { className: "k-lesson-row-title" },
        h("span", { className: "k-visually-hidden" }, t(`Les ${format(number)}: `, `Ders ${format(number)}: `)),
        href ? h("a", { href, className: "k-stretched-link" }, title) : title),
      h("p", { className: "k-lesson-row-meta" }, typeLabel, xp ? ` · ${format(xp)} XP` : null),
    ),
    h(KStatusText, { status: statusKind[status] }, lessonStatusLabel(status, t)),
  );
}

/* ---------- Resultaat ---------- */

export function KResultCard({
  passed,
  score,
  total,
  title,
  text,
  chips,
  status,
  actions,
  titleId,
  language,
}: {
  passed: boolean;
  score: number;
  total: number;
  title: ReactNode;
  text: ReactNode;
  chips?: ReactNode;
  status?: ReactNode;
  /** Hoofdknop eerst, daarna hoogstens één secundaire. */
  actions: ReactNode;
  titleId?: string;
  language: InterfaceLanguage;
}) {
  return h("section", { className: "k-result-card", "data-passed": passed ? "true" : "false", "aria-labelledby": titleId },
    h(KScoreRing, { score, total, passed, language }),
    h("h2", { id: titleId, className: "k-result-card-title" }, title),
    h("p", { className: "k-result-card-text" }, text),
    chips ? h("div", { className: "k-result-card-chips" }, chips) : null,
    status ?? null,
    h("div", { className: "k-result-card-actions" }, actions),
  );
}

/* ---------- Onderbalk ---------- */

/** Onderbalk van het lesscherm: Vorige, positie, één hoofdactie. Op de telefoon vast onderaan. */
export function KActionBar({ previous, position, primary, label }: { previous?: ReactNode; position?: ReactNode; primary: ReactNode; label: string }) {
  return h("nav", { className: "k-action-bar", "aria-label": label },
    h("div", { className: "k-action-bar-inner" },
      h("div", { className: "k-action-bar-previous" }, previous ?? null),
      position ? h("p", { className: "k-action-bar-position" }, position) : null,
      h("div", { className: "k-action-bar-primary" }, primary),
    ),
  );
}

/* ---------- Lijst (tabel op desktop, kaarten op de telefoon) ---------- */

export type DataListColumn = { key: string; label: string; /** Verberg het kolomlabel op de telefoon (bv. naam of acties). */ hideLabelOnPhone?: boolean };

export function KDataList({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: DataListColumn[];
  rows: Array<{ key: string; cells: Record<string, ReactNode> }>;
}) {
  return h("div", { className: "k-data-list" },
    h("table", null,
      h("caption", { className: "k-visually-hidden" }, caption),
      h("thead", null, h("tr", null, ...columns.map((column) => h("th", { key: column.key, scope: "col" }, column.label)))),
      h("tbody", null, ...rows.map((row) => h("tr", { key: row.key },
        ...columns.map((column, index) => h(index === 0 ? "th" : "td", {
          key: column.key, scope: index === 0 ? "row" : undefined,
          "data-label": column.hideLabelOnPhone ? undefined : column.label,
          "data-column": column.key,
        }, row.cells[column.key] ?? null))))),
    ),
  );
}
