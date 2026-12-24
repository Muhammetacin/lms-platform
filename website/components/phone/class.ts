import type { KStatus } from "@/components/kademe-ui";
import type { UiIconName } from "@/components/ui-icon";
import type { AttendanceStatus } from "@/lib/learner-trophy-core";
import type { Translate } from "../../language";

/** Verzonnen klas voor de voorbeelden. */
export const pupils = ["Defne Erdoğan", "Ela Polat", "Emre Aydın", "Kerem Yalçın", "Yusuf Demir", "Zehra Koç"] as const;
export const parentOf = "Emre Aydın";

export const statuses: AttendanceStatus[] = ["PRESENT", "LATE", "EXCUSED", "ABSENT"];

export const statusLook: Record<AttendanceStatus, { icon: UiIconName; kind: KStatus }> = {
  PRESENT: { icon: "check", kind: "done" }, LATE: { icon: "clock", kind: "waiting" },
  EXCUSED: { icon: "info", kind: "info" }, ABSENT: { icon: "close", kind: "error" },
};

export function statusName(status: AttendanceStatus, t: Translate) {
  return { PRESENT: t("Aanwezig", "Var"), LATE: t("Te laat", "Geç kaldı"), EXCUSED: t("Gewettigd afwezig", "İzinli devamsız"), ABSENT: t("Ongewettigd afwezig", "İzinsiz devamsız") }[status];
}

export type Mark = { status: AttendanceStatus | null; note: string };
export const emptyMarks = (): Mark[] => pupils.map(() => ({ status: null, note: "" }));
