import { createElement as h } from "react";
import { interfaceLocale, interfaceNumber, interfaceText, type InterfaceLanguage } from "../lib/interface-language.ts";
import type { TeacherToDo, TodaySession } from "../lib/teacher-work-prisma-store.ts";
import { KIconTile, KStatusText } from "./kademe-ui.ts";
import { UiIcon, type UiIconName } from "./ui-icon.ts";

/**
 * Kademe 2.0 (v1.4.13, #215a): het dashboard van de leraar begint met "Vandaag" (lessen in het klasboek, met één knop
 * "Aanwezigheid opnemen") en "Te doen" (actietegels met één knop). Een tegel met 0 is grijs en zegt dat alles klaar is.
 */
export function TeacherToday({ sessions, today, language }: { sessions: TodaySession[]; today: string; language: InterfaceLanguage }) {
  const t = interfaceText(language);
  if (sessions.length === 0) return null;
  return h("section", { className: "teacher-today", "aria-labelledby": "teacher-today-title" },
    h("h2", { id: "teacher-today-title" }, t("Vandaag", "Bugün")),
    h("ul", { className: "teacher-today-list" }, sessions.map((session) => h("li", { key: session.id, className: "teacher-today-item" },
      h(KIconTile, { icon: "calendar", size: 40 }),
      h("div", { className: "teacher-today-text" },
        h("p", { className: "teacher-today-topic" }, session.topic),
        h("p", { className: "teacher-today-meta" }, [session.startTime, session.teamName].filter(Boolean).join(" · ")),
        session.attendanceTaken ? h(KStatusText, { status: "done" }, t("Aanwezigheid opgenomen", "Yoklama alındı")) : null,
      ),
      h("a", {
        className: session.attendanceTaken ? "secondary-action" : "primary-action",
        href: `/admin/klasboek?klas=${encodeURIComponent(session.teamId)}&week=${today}`,
        "aria-label": `${session.attendanceTaken ? t("Klasboek openen", "Sınıf defterini aç") : t("Aanwezigheid opnemen", "Yoklama al")} — ${session.teamName}`,
      }, session.attendanceTaken ? t("Klasboek openen", "Sınıf defterini aç") : t("Aanwezigheid opnemen", "Yoklama al")),
    ))),
  );
}

type ToDoTile = { key: string; icon: UiIconName; count: number; title: string; done: string; action: string; href: string };

export function TeacherToDoTiles({ toDo, language, showBadges = true }: { toDo: TeacherToDo; language: InterfaceLanguage; showBadges?: boolean }) {
  const t = interfaceText(language);
  const { format } = interfaceNumber(language);
  const review = toDo.tasks + toDo.quizzes;
  const tiles: ToDoTile[] = [
    {
      key: "review", icon: "pencil", count: review,
      title: review === 1 ? t("1 inzending nakijken", "1 gönderimi değerlendir") : t(`${format(review)} inzendingen nakijken`, `${format(review)} gönderimi değerlendir`),
      done: t("Alles is nagekeken", "Hepsi değerlendirildi"), action: t("Nakijken", "Değerlendir"), href: "/admin/nakijken",
    },
    ...(showBadges ? [{
      key: "badges", icon: "badge" as const, count: toDo.badges,
      title: toDo.badges === 1 ? t("1 klasbadge verlengen", "1 sınıf rozetini yenile") : t(`${format(toDo.badges)} klasbadges verlengen`, `${format(toDo.badges)} sınıf rozetini yenile`),
      done: t("Geen klasbadges te verlengen", "Yenilenecek rozet yok"), action: t("Controleren", "Kontrol et"), href: "/admin/badges#class-badge-review",
    }] : []),
    {
      key: "drafts", icon: "courses", count: toDo.drafts,
      title: toDo.drafts === 1 ? t("1 cursus in concept", "1 taslak kurs") : t(`${format(toDo.drafts)} cursussen in concept`, `${format(toDo.drafts)} taslak kurs`),
      done: t("Geen cursussen in concept", "Taslak kurs yok"), action: t("Cursussen", "Kurslar"), href: "/admin/courses",
    },
  ];
  return h("section", { className: "teacher-todo", "aria-labelledby": "teacher-todo-title" },
    h("h2", { id: "teacher-todo-title" }, t("Te doen", "Yapılacaklar")),
    h("ul", { className: "teacher-todo-grid" }, tiles.map((tile) => h("li", {
      key: tile.key, className: "teacher-todo-tile", "data-empty": tile.count === 0 ? "true" : undefined,
    },
      h(KIconTile, { icon: tile.count === 0 ? "checkCircle" : tile.icon, tone: tile.count === 0 ? "neutral" : "accent", size: 56 }),
      h("p", { className: "teacher-todo-title" }, tile.count === 0 ? tile.done : tile.title),
      h("a", { className: tile.count === 0 ? "secondary-action" : "primary-action", href: tile.href }, tile.action, h(UiIcon, { name: "arrow" })),
    ))),
  );
}

/** "Zaterdag 19 december" voor de kop van Vandaag. */
export function todayLabel(today: string, language: InterfaceLanguage) {
  const text = new Intl.DateTimeFormat(interfaceLocale(language), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${today}T00:00:00Z`));
  return text.charAt(0).toLocaleUpperCase(interfaceLocale(language)) + text.slice(1);
}
