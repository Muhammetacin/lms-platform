import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { auditActionLabel } from "./audit-log-core.ts";
import { feedbackCategoryLabel, feedbackStatusLabel, feedbackTicketCode } from "./feedback-core.ts";
import { interfaceText, organizationRoleLabel, type InterfaceLanguage } from "./interface-language.ts";
import { csvCell } from "./reporting-core.ts";
import { zipFileName, zipSegment, type ZipFile } from "./zip-stream.ts";

/**
 * LMS-180 (#259): everything Kademe stores for one school. Left out on purpose: password hashes, session,
 * invitation and reset tokens (security data), the internal notes, priority and planning of the
 * platformbeheerder on reports, and the AI log and budget (REGELS 10: not for the school).
 */
export const SCHOOL_EXPORT_VERSION = 1;
/** Quiz attempts carry the full questions and answers, so they are read and written in parts. */
export const QUIZ_ATTEMPT_BATCH = 500;

type Cell = string | number | boolean | Date | null;
export type SchoolExportData = NonNullable<Awaited<ReturnType<typeof collectSchoolData>>>;

const dateTime = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" });
const day = (value: Date) => value.toISOString().slice(0, 10);

/** Reads the school's records; run it in one transaction so that all lists show the same moment. */
export async function collectSchoolData(db: Prisma.TransactionClient, organizationId: string, now = new Date()) {
  const school = await db.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, createdAt: true, classbookEnabled: true, leaderboardEnabled: true },
  });
  if (!school) return null;
  const where = { organizationId };
  const members = await db.organizationMembership.findMany({
    where,
    select: {
      id: true, userId: true, role: true, active: true, deactivatedAt: true, employeeName: true, jobTitle: true, department: true,
      phone: true, employeeNumber: true, playfulnessChoice: true, createdAt: true,
      user: { select: { email: true, name: true, privacyAcceptedVersion: true, privacyAcceptedAt: true } },
    },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  const classes = await db.team.findMany({
    where,
    select: {
      id: true, name: true, description: true, playfulness: true, leaderboardEnabled: true, archivedAt: true, createdAt: true,
      memberships: { select: { membershipId: true, createdAt: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const courses = await db.course.findMany({
    where,
    select: {
      id: true, title: true, description: true, status: true, publishedAt: true, awardKind: true, catalogListed: true,
      aiContent: true, aiApprovedAt: true, createdAt: true,
      memberAssignments: { select: { membershipId: true, createdAt: true } },
      teamAssignments: { select: { teamId: true, createdAt: true } },
      enrollments: { select: { membershipId: true, createdAt: true } },
      modules: {
        select: {
          id: true, title: true, description: true, position: true,
          lessons: {
            select: {
              id: true, title: true, type: true, position: true, textContent: true, richContent: true, contentUrl: true, taskCriteria: true,
              upload: { select: { name: true, mediaType: true, altText: true, downloadable: true } },
              quiz: {
                select: {
                  id: true, kind: true, minimumScore: true, maxAttempts: true,
                  questions: {
                    select: { position: true, type: true, prompt: true, options: true, correctIndex: true, correctIndexes: true, modelAnswer: true },
                    orderBy: { position: "asc" },
                  },
                },
              },
            },
            orderBy: { position: "asc" },
          },
        },
        orderBy: { position: "asc" },
      },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const completions = await db.lessonCompletion.findMany({
    where, select: { lessonId: true, membershipId: true, completedAt: true }, orderBy: [{ completedAt: "asc" }, { lessonId: "asc" }, { membershipId: "asc" }],
  });
  const quizResults = await db.quizAttempt.findMany({
    where,
    select: { id: true, quizId: true, membershipId: true, score: true, totalQuestions: true, pendingReview: true, reviewedAt: true, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const tasks = await db.taskSubmission.findMany({
    where,
    select: { id: true, lessonId: true, membershipId: true, text: true, status: true, feedback: true, reviewedAt: true, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const awards = await db.courseAward.findMany({
    where,
    select: { id: true, membershipId: true, courseId: true, kind: true, courseTitle: true, recipientName: true, issuedAt: true },
    orderBy: [{ issuedAt: "asc" }, { id: "asc" }],
  });
  const classBadges = await db.classBadge.findMany({
    where,
    select: {
      id: true, titleNl: true, titleTr: true, descriptionNl: true, descriptionTr: true, icon: true, grade: true, validityMonths: true, createdAt: true,
      awards: {
        select: { id: true, membershipId: true, awardedById: true, note: true, awardedAt: true, expiresAt: true, revokedAt: true },
        orderBy: [{ awardedAt: "asc" }, { id: "asc" }],
      },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const classbook = await db.classSession.findMany({
    where,
    select: {
      id: true, teamId: true, date: true, startTime: true, topic: true, summary: true, homework: true, attendanceTakenAt: true,
      homeworkModule: { select: { title: true, course: { select: { title: true } } } },
      attendance: { select: { membershipId: true, status: true, note: true, recordedAt: true }, orderBy: { membershipId: "asc" } },
    },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  const reports = await db.feedbackTicket.findMany({
    where,
    select: {
      number: true, category: true, status: true, title: true, description: true, stepsToReproduce: true, expected: true, actual: true,
      authorUserId: true, createdAt: true, closedAt: true,
      comments: { where: { kind: "COMMENT" }, select: { body: true, createdAt: true, authorUserId: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
    orderBy: { number: "asc" },
  });
  const auditLog = await db.auditEvent.findMany({
    where, select: { id: true, createdAt: true, actorUserId: true, action: true, targetId: true, relatedId: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return {
    format: "kademe-school-data", version: SCHOOL_EXPORT_VERSION, exportedAt: now,
    school, members, classes, courses, completions, quizResults, tasks, awards, classBadges, classbook, reports, auditLog,
  };
}

/** BOM, semicolons and CRLF: Excel in Belgium and Turkey opens the file straight into columns. */
export function csvFile(rows: Cell[][], language: InterfaceLanguage): Uint8Array {
  const t = interfaceText(language);
  const cell = (value: Cell) => csvCell(value instanceof Date ? dateTime.format(value)
    : typeof value === "boolean" ? (value ? t("ja", "evet") : t("nee", "hayır")) : value);
  return Buffer.from(`\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`, "utf8");
}

export function schoolTables(data: SchoolExportData, language: InterfaceLanguage): Array<{ name: string; rows: Cell[][] }> {
  const t = interfaceText(language);
  const unknown = t("niet meer aanwezig", "artık mevcut değil");
  const memberName = (member: SchoolExportData["members"][number]) => member.employeeName?.trim() || member.user.name?.trim() || member.user.email;
  const members = new Map(data.members.map((member) => [member.id, member]));
  const byUser = new Map(data.members.map((member) => [member.userId, memberName(member)]));
  const classes = new Map(data.classes.map((item) => [item.id, item.name]));
  /** Name and e-mail, because two learners can have the same name. */
  const person = (id: string): [string, string] => {
    const member = members.get(id);
    return member ? [memberName(member), member.user.email] : [unknown, ""];
  };
  // Not a member of this school: the platformbeheerder, or somebody who was deleted since.
  const staff = (userId: string | null) => (userId && byUser.get(userId)) || t("platformbeheerder of verwijderd account", "platform yöneticisi veya silinmiş hesap");

  const lessons = data.courses.flatMap((course) => course.modules.flatMap((module) => module.lessons.map((lesson) => ({ course, module, lesson }))));
  const lessonById = new Map(lessons.map((item) => [item.lesson.id, item]));
  const lessonByQuiz = new Map(lessons.flatMap((item) => item.lesson.quiz ? [[item.lesson.quiz.id, item] as const] : []));
  const lessonCells = (item: (typeof lessons)[number] | undefined): [string, string] => item ? [item.course.title, item.lesson.title] : [unknown, unknown];

  const lessonTypes = {
    TEXT: t("tekst", "metin"), VIDEO: "video", PDF: t("document", "belge"), IMAGE: t("afbeelding", "görsel"),
    LINK: t("link", "bağlantı"), QUIZ: "quiz", TASK: t("opdracht", "ödev"),
  };
  const taskStatus = { PENDING: t("na te kijken", "bekliyor"), APPROVED: t("goedgekeurd", "onaylandı"), REJECTED: t("opnieuw maken", "yeniden yapılacak") };
  const grades = { BRONZE: t("brons", "bronz"), SILVER: t("zilver", "gümüş"), GOLD: t("goud", "altın") };
  const attendance = {
    PRESENT: t("aanwezig", "geldi"), LATE: t("te laat", "geç geldi"),
    EXCUSED: t("gewettigd afwezig", "izinli"), ABSENT: t("ongewettigd afwezig", "izinsiz"),
  };
  const named = new Map<string, string>([
    [data.school.id, data.school.name],
    ...data.members.map((member) => [member.id, memberName(member)] as const),
    ...classes,
    ...data.courses.map((course) => [course.id, course.title] as const),
    ...data.classBadges.flatMap((badge) => [
      [badge.id, badge.titleNl] as const,
      ...badge.awards.map((award) => [award.id, `${badge.titleNl} · ${person(award.membershipId)[0]}`] as const),
    ]),
    ...data.classbook.map((session) => [session.id, `${session.topic} (${day(session.date)})`] as const),
  ]);

  const learner = t("Leerling", "Öğrenci");
  const email = t("E-mail", "E-posta");
  const klas = t("Klas", "Sınıf");
  const course = t("Cursus", "Kurs");
  const lesson = t("Les", "Ders");
  const date = t("Datum", "Tarih");
  const note = t("Opmerking", "Not");

  return [
    {
      name: t("leden", "uyeler"),
      rows: [
        [t("Naam", "Ad"), email, t("Rol", "Rol"), t("Leerlingnummer", "Öğrenci numarası"), t("Klassen", "Sınıflar"), t("Telefoon", "Telefon"), t("Functie", "Görev"), t("Afdeling", "Bölüm"), t("Actief", "Etkin"), t("Lid sinds", "Üyelik tarihi")],
        ...data.members.map((member) => [
          memberName(member), member.user.email, organizationRoleLabel(member.role, language), member.employeeNumber,
          data.classes.filter((item) => item.memberships.some(({ membershipId }) => membershipId === member.id)).map((item) => item.name).join(", "),
          member.phone, member.jobTitle, member.department, member.active, member.createdAt,
        ]),
      ],
    },
    {
      name: t("klassen", "siniflar"),
      rows: [
        [klas, t("Omschrijving", "Açıklama"), t("Gearchiveerd", "Arşivlendi"), t("Naam", "Ad"), email, t("In klas sinds", "Sınıfa giriş")],
        ...data.classes.flatMap((item): Cell[][] => item.memberships.length === 0
          ? [[item.name, item.description, item.archivedAt !== null, null, null, null]]
          : item.memberships.map((membership) => [item.name, item.description, item.archivedAt !== null, ...person(membership.membershipId), membership.createdAt])),
      ],
    },
    {
      name: t("cursussen", "kurslar"),
      rows: [
        [course, t("Gepubliceerd", "Yayında"), t("Module", "Modül"), lesson, t("Soort", "Tür"), t("Tekst", "Metin"), t("Link", "Bağlantı"), t("Bestand", "Dosya")],
        ...data.courses.flatMap((item): Cell[][] => {
          const rows = item.modules.flatMap((module) => module.lessons.map((entry): Cell[] => [
            item.title, item.status === "PUBLISHED", module.title, entry.title, lessonTypes[entry.type], entry.textContent, entry.contentUrl, entry.upload?.name ?? null,
          ]));
          return rows.length > 0 ? rows : [[item.title, item.status === "PUBLISHED", null, null, null, null, null, null]];
        }),
      ],
    },
    {
      name: t("cursustoegang", "kurs-erisimi"),
      rows: [
        [course, t("Toegewezen aan", "Atanan"), email, t("Soort", "Tür"), date],
        ...data.courses.flatMap((item): Cell[][] => [
          ...item.teamAssignments.map((entry): Cell[] => [item.title, classes.get(entry.teamId) ?? unknown, null, t("klas", "sınıf"), entry.createdAt]),
          ...item.memberAssignments.map((entry): Cell[] => [item.title, ...person(entry.membershipId), t("persoonlijk", "kişisel"), entry.createdAt]),
          ...item.enrollments.map((entry): Cell[] => [item.title, ...person(entry.membershipId), t("zelf ingeschreven", "kendi kaydoldu"), entry.createdAt]),
        ]),
      ],
    },
    {
      name: t("afgeronde-lessen", "tamamlanan-dersler"),
      rows: [
        [learner, email, course, lesson, t("Afgerond op", "Tamamlanma")],
        ...data.completions.map((item) => [...person(item.membershipId), ...lessonCells(lessonById.get(item.lessonId)), item.completedAt]),
      ],
    },
    {
      name: t("quizresultaten", "quiz-sonuclari"),
      rows: [
        [learner, email, course, lesson, t("Score", "Puan"), t("Aantal vragen", "Soru sayısı"), t("Nog na te kijken", "İnceleme bekliyor"), date],
        ...data.quizResults.map((item) => [
          ...person(item.membershipId), ...lessonCells(lessonByQuiz.get(item.quizId)), item.score, item.totalQuestions, item.pendingReview, item.createdAt,
        ]),
      ],
    },
    {
      name: t("opdrachten", "odevler"),
      rows: [
        [learner, email, course, lesson, t("Antwoord", "Cevap"), t("Stand", "Durum"), t("Reactie van de leraar", "Öğretmen yorumu"), t("Ingediend", "Teslim"), t("Nagekeken", "İncelendi")],
        ...data.tasks.map((item) => [
          ...person(item.membershipId), ...lessonCells(lessonById.get(item.lessonId)), item.text, taskStatus[item.status], item.feedback, item.createdAt, item.reviewedAt,
        ]),
      ],
    },
    {
      name: t("certificaten-en-cursusbadges", "sertifikalar-ve-kurs-rozetleri"),
      rows: [
        [t("Naam op bewijs", "Belgedeki ad"), learner, email, course, t("Soort", "Tür"), t("Behaald op", "Kazanma tarihi")],
        ...data.awards.map((item) => [
          item.recipientName, ...person(item.membershipId), item.courseTitle, item.kind === "CERTIFICATE" ? t("certificaat", "sertifika") : "badge", item.issuedAt,
        ]),
      ],
    },
    {
      name: t("klasbadges", "sinif-rozetleri"),
      rows: [
        ["Badge", t("Niveau", "Seviye"), learner, email, note, t("Uitgereikt door", "Veren"), t("Uitgereikt op", "Verilme"), t("Geldig tot", "Geçerlilik sonu"), t("Ingetrokken op", "Geri alınma")],
        ...data.classBadges.flatMap((badge) => badge.awards.map((award): Cell[] => [
          badge.titleNl, grades[badge.grade], ...person(award.membershipId), award.note, staff(award.awardedById), award.awardedAt, award.expiresAt, award.revokedAt,
        ])),
      ],
    },
    {
      name: t("klasboek-lessen", "sinif-defteri-dersler"),
      rows: [
        [date, t("Beginuur", "Başlangıç"), klas, t("Onderwerp", "Konu"), t("Lesnotitie", "Ders notu"), t("Huiswerk", "Ödev"), t("Huiswerk: module", "Ödev: modül")],
        ...data.classbook.map((item) => [day(item.date), item.startTime, classes.get(item.teamId) ?? unknown, item.topic, item.summary, item.homework,
          item.homeworkModule && `${item.homeworkModule.course.title}: ${item.homeworkModule.title}`]),
      ],
    },
    {
      name: t("klasboek-aanwezigheid", "sinif-defteri-yoklama"),
      rows: [
        [date, klas, t("Onderwerp", "Konu"), learner, email, t("Stand", "Durum"), note],
        ...data.classbook.flatMap((item) => item.attendance.map((entry): Cell[] => [
          day(item.date), classes.get(item.teamId) ?? unknown, item.topic, ...person(entry.membershipId), attendance[entry.status], entry.note,
        ])),
      ],
    },
    {
      name: t("meldingen", "bildirimler"),
      rows: [
        [t("Nummer", "Numara"), date, t("Ingediend door", "Gönderen"), t("Soort", "Tür"), t("Stand", "Durum"), t("Titel", "Başlık"), t("Omschrijving", "Açıklama"), t("Reacties", "Yorumlar")],
        ...data.reports.map((item) => [
          feedbackTicketCode(item.number), item.createdAt, staff(item.authorUserId), feedbackCategoryLabel(item.category, language),
          feedbackStatusLabel(item.status, language), item.title, item.description, item.comments.map(({ body }) => body).join("\n"),
        ]),
      ],
    },
    {
      name: t("auditlog", "denetim-kaydi"),
      rows: [
        [date, t("Wie", "Kim"), t("Actie", "İşlem"), t("Betreft", "Konu"), t("Met", "İlgili")],
        ...data.auditLog.map((item) => [
          item.createdAt, staff(item.actorUserId), auditActionLabel(item.action, language), named.get(item.targetId) ?? unknown,
          item.relatedId ? named.get(item.relatedId) ?? unknown : null,
        ]),
      ],
    },
  ];
}

function readMe(data: SchoolExportData, language: InterfaceLanguage) {
  const t = interfaceText(language);
  return [
    t(`Alle gegevens van ${data.school.name} in Kademe`, `${data.school.name} okulunun Kademe'deki tüm verileri`),
    t(`Gemaakt op ${dateTime.format(data.exportedAt)} (Belgische tijd)`, `Oluşturulma: ${dateTime.format(data.exportedAt)} (Belçika saati)`),
    "",
    t("LET OP: dit bestand bevat persoonsgegevens van leerlingen. Bewaar het veilig, stuur het niet per e-mail en wis het als je het niet meer nodig hebt.",
      "DİKKAT: Bu dosya öğrencilerin kişisel verilerini içerir. Güvenli bir yerde saklayın, e-postayla göndermeyin ve ihtiyacınız kalmadığında silin."),
    "",
    t("tabellen/: lijsten die je met Excel opent.", "tablolar/: Excel ile açabileceğiniz listeler."),
    t("lesbestanden/: de afbeeldingen, documenten en video's bij de lessen.", "ders-dosyalari/: Derslerdeki görseller, belgeler ve videolar."),
    t("profielfotos/: de profielfoto's van de leden.", "profil-fotograflari/: Üyelerin profil fotoğrafları."),
    t("json/: dezelfde gegevens met alle quizvragen en antwoorden, voor een ander computersysteem.", "json/: Tüm quiz soruları ve cevaplarıyla aynı veriler; başka bir bilgisayar sistemi için."),
    "",
    t("Niet opgenomen: wachtwoorden, aanmeldgegevens, openstaande uitnodigingslinks, technische logboeken en de screenshots bij meldingen.",
      "Dahil değildir: parolalar, oturum bilgileri, bekleyen davet bağlantıları, teknik kayıtlar ve bildirimlerdeki ekran görüntüleri."),
    "",
  ].join("\r\n");
}

const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 1), "utf8");

/** The files of the archive. Lesson files, photos and quiz answers are read one by one while the download runs. */
export async function* schoolExportFiles(
  db: Pick<PrismaClient, "lessonUpload" | "lessonImage" | "learnerProfilePhoto" | "quizAttempt">,
  data: SchoolExportData,
  language: InterfaceLanguage,
): AsyncGenerator<ZipFile> {
  const t = interfaceText(language);
  const organizationId = data.school.id;
  yield { name: t("LEESMIJ.txt", "BENIOKU.txt"), data: Buffer.from(`\uFEFF${readMe(data, language)}`, "utf8"), compress: true };
  for (const { name, rows } of schoolTables(data, language)) {
    yield { name: `${t("tabellen", "tablolar")}/${name}.csv`, data: csvFile(rows, language), compress: true };
  }
  yield { name: `json/${t("gegevens", "veriler")}.json`, data: json(data), compress: true };

  let cursor: string | undefined;
  for (let part = 1; ; part += 1) {
    const attempts = await db.quizAttempt.findMany({
      where: { organizationId, createdAt: { lte: data.exportedAt }, ...(cursor ? { id: { gt: cursor } } : {}) },
      select: { id: true, quizId: true, membershipId: true, selections: true, answers: true, questions: true, score: true, totalQuestions: true, pendingReview: true, reviewedAt: true, createdAt: true },
      orderBy: { id: "asc" },
      take: QUIZ_ATTEMPT_BATCH,
    });
    if (attempts.length === 0) break;
    yield { name: `json/${t("quizantwoorden", "quiz-cevaplari")}-${part}.json`, data: json(attempts), compress: true };
    if (attempts.length < QUIZ_ATTEMPT_BATCH) break;
    cursor = attempts.at(-1)!.id;
  }

  for (const [courseIndex, course] of data.courses.entries()) {
    const withFile = course.modules.flatMap((module) => module.lessons).filter((lesson) => lesson.upload || lesson.richContent);
    for (const [index, lesson] of withFile.entries()) {
      // The numbers keep two courses or lessons with the same title apart.
      const folder = `${t("lesbestanden", "ders-dosyalari")}/${courseIndex + 1} ${zipSegment(course.title)}/${index + 1} ${zipSegment(lesson.title)}`;
      const images = lesson.richContent
        ? await db.lessonImage.findMany({ where: { lessonId: lesson.id, lesson: { organizationId } }, select: { id: true, mediaType: true, bytes: true } })
        : [];
      for (const image of images) yield { name: `${folder}/${image.id}.${image.mediaType.slice("image/".length)}`, data: image.bytes };
      const upload = await db.lessonUpload.findFirst({ where: { lessonId: lesson.id, lesson: { organizationId } }, select: { name: true, bytes: true } });
      // Removed by a teacher while the download runs.
      if (!upload) continue;
      yield { name: `${folder}/${zipFileName(upload.name)}`, data: upload.bytes };
    }
  }

  for (const [index, member] of data.members.entries()) {
    const photo = await db.learnerProfilePhoto.findFirst({ where: { membershipId: member.id, membership: { organizationId } }, select: { mediaType: true, bytes: true } });
    if (!photo) continue;
    const extension = photo.mediaType === "image/png" ? "png" : photo.mediaType === "image/webp" ? "webp" : "jpg";
    yield {
      name: `${t("profielfotos", "profil-fotograflari")}/${index + 1} ${zipSegment(member.employeeName || member.user.name || member.user.email)}.${extension}`,
      data: photo.bytes,
    };
  }
}
