import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { csvCell, readReportFilters } from "@/lib/reporting-core";
import { getAllCourseReports } from "@/lib/reporting-server";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/** v1.4.25 (#215d): Rapportage downloaden als CSV, met dezelfde filters als de pagina; alleen cijfers per cursus, geen namen. */
export async function GET(request: Request) {
  const t = interfaceText(await readInterfaceLanguage());
  const filters = readReportFilters(Object.fromEntries(new URL(request.url).searchParams));
  let rows: Awaited<ReturnType<typeof getAllCourseReports>>;
  try {
    rows = await getAllCourseReports(filters);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") return Response.json({ error: "unauthenticated" }, { status: 401, headers });
    if (access === "denied") return Response.json({ error: "forbidden" }, { status: 403, headers });
    logFailure("Course report export could not be completed.", error);
    return Response.json({ error: "export_unavailable" }, { status: 503, headers });
  }
  const header = [
    t("Cursus", "Kurs"), t("Leerlingen met toegang", "Erişimi olan öğrenciler"), t("Nog niet gestart", "Başlanmadı"),
    t("Bezig", "Devam ediyor"), t("Afgerond", "Tamamlandı"), t("Gemiddelde voortgang (%)", "Ortalama ilerleme (%)"),
    t("Gemiddelde quizscore (%)", "Ortalama test puanı (%)"), t("Quizdeelnemers", "Test katılımcıları"),
  ];
  const lines = [header, ...rows.map((row) => [
    row.title, row.assigned, row.notStarted, row.inProgress, row.completed, row.averageProgress, row.averageQuizScore, row.quizParticipants,
  ])].map((cells) => cells.map(csvCell).join(";"));
  const date = new Date().toISOString().slice(0, 10);
  // BOM + puntkomma: Excel in België en Turkije opent het bestand meteen in kolommen.
  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kademe-rapportage-${date}.csv"`,
    },
  });
}
