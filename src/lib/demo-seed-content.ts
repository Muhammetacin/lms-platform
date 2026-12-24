/**
 * LMS-139: content of the demo school Yıldız (Dutch and Turkish side by side) and the shape every demo school has.
 * The single-language schools are in demo-seed-content-tr.ts and demo-seed-content-nl.ts. Every name and e-mail address here is fictitious;
 * all addresses use the reserved example.com domain so no message can ever reach a real person.
 */
import type { AuthorQuizQuestion, QuizKind } from "./quiz-core.ts";

export const DEMO_SCHOOL = {
  name: "Weekendschool Yıldız (demo)",
  slug: "demo-weekendschool-yildiz",
  emailDomain: "yildiz.example.com",
} as const;

export type DemoRole = "OWNER" | "ADMIN" | "COACH" | "MEMBER";

export type DemoStaff = { key: string; name: string; email: string; role: Exclude<DemoRole, "MEMBER">; jobTitle: string; department?: string };

const mail = (local: string) => `${local}@${DEMO_SCHOOL.emailDomain}`;

export const demoStaff: readonly DemoStaff[] = [
  { key: "directeur", name: "Ayşe Yıldırım", email: mail("directeur"), role: "OWNER", jobTitle: "Directeur · Müdür" },
  { key: "beheer", name: "Hasan Öztürk", email: mail("beheer"), role: "ADMIN", jobTitle: "Schoolbeheerder · Okul yöneticisi" },
  { key: "elif", name: "Elif Kaya", email: mail("elif.kaya"), role: "COACH", jobTitle: "Leraar Turks · Türkçe öğretmeni", department: "Türkçe" },
  { key: "murat", name: "Murat Şahin", email: mail("murat.sahin"), role: "COACH", jobTitle: "Leraar rekenen · Matematik öğretmeni", department: "Matematik" },
  { key: "zeynep", name: "Zeynep Arslan", email: mail("zeynep.arslan"), role: "COACH", jobTitle: "Leraar Nederlands en geschiedenis · Hollandaca ve tarih öğretmeni", department: "Hollandaca" },
];

/** `weekday` (0 = Sunday, 6 = Saturday) and `startTime` place the weekly lesson in the Klasboek (LMS-166). */
export type DemoClass = { key: string; name: string; description: string; teachers: string[]; weekday: number; startTime: string; /** Ages in the class, for texts where a learner gives their age. */ ages?: readonly [number, number] };

export const demoClasses: readonly DemoClass[] = [
  { key: "g34", name: "Groep 3-4 · 7-9 yaş", description: "Zaterdag 10:00-12:30 · Cumartesi 10:00-12:30", teachers: ["elif", "zeynep"], weekday: 6, startTime: "10:00" },
  { key: "g56", name: "Groep 5-6 · 9-11 yaş", description: "Zaterdag 13:00-15:30 · Cumartesi 13:00-15:30", teachers: ["elif", "murat"], weekday: 6, startTime: "13:00" },
  { key: "brug", name: "Brugklas · 12-13 yaş", description: "Zondag 10:00-12:30 · Pazar 10:00-12:30", teachers: ["murat", "zeynep"], weekday: 0, startTime: "10:00" },
  { key: "tieners", name: "Tieners · 14-16 yaş", description: "Zondag 13:00-15:30 · Pazar 13:00-15:30", teachers: ["elif", "murat", "zeynep"], weekday: 0, startTime: "13:00" },
];

export type DemoLearnerNames = ReadonlyArray<readonly [string, string, string]>;

/** Learners: [first name, last name, class]. Engagement (how much they do) is derived from the position, so the demo is always the same. */
const learnerNames: DemoLearnerNames = [
  ["Emre", "Aydın", "g34"], ["Zehra", "Koç", "g34"], ["Yusuf", "Demir", "g34"], ["Ela", "Polat", "g34"], ["Kerem", "Yalçın", "g34"], ["Defne", "Erdoğan", "g34"],
  ["Mert", "Kılıç", "g56"], ["Elif Naz", "Çetin", "g56"], ["Ömer", "Kurt", "g56"], ["Ecrin", "Özkan", "g56"], ["Berat", "Aksoy", "g56"], ["Nisa", "Şimşek", "g56"],
  ["Burak", "Doğan", "brug"], ["Hira", "Güneş", "brug"], ["Eymen", "Tekin", "brug"], ["Azra", "Bulut", "brug"], ["Kaan", "Uçar", "brug"], ["Meryem", "Acar", "brug"],
  ["Emir", "Karaca", "tieners"], ["Selin", "Ateş", "tieners"], ["Arda", "Keskin", "tieners"], ["Beyza", "Avcı", "tieners"], ["Furkan", "Yavuz", "tieners"], ["İrem", "Coşkun", "tieners"],
];

const asciiFold = (value: string) => value
  .replace(/ı/g, "i").replace(/İ/g, "i").replace(/ş/gi, "s").replace(/ğ/gi, "g").replace(/ü/gi, "u")
  .replace(/ö/gi, "o").replace(/ç/gi, "c").toLowerCase().replace(/[^a-z]+/g, "");

export type DemoLearner = { key: string; name: string; email: string; classKey: string; number: string };

export function demoLearnerAccounts(names: DemoLearnerNames, emailDomain: string): readonly DemoLearner[] {
  return names.map(([first, last, classKey], index) => ({
    key: `learner-${index + 1}`,
    name: `${first} ${last}`,
    email: `${asciiFold(first)}.${asciiFold(last)}@${emailDomain}`,
    classKey,
    number: `L${String(index + 1).padStart(3, "0")}`,
  }));
}

export const demoLearners = demoLearnerAccounts(learnerNames, DEMO_SCHOOL.emailDomain);

export type DemoQuiz = { kind: QuizKind; minimumScore: number | null; maxAttempts: number | null; questions: AuthorQuizQuestion[] };

export type DemoLesson =
  | { title: string; type: "TEXT"; text: string }
  | { title: string; type: "LINK"; url: string }
  | { title: string; type: "TASK"; text: string; criteria: string[]; teacher: string; /** What learners hand in; without it `taskAnswers` of the school is used. */ answers?: string[] }
  | { title: string; type: "QUIZ"; quiz: DemoQuiz; teacher: string };

export type DemoCourse = {
  key: string;
  title: string;
  description: string;
  published: boolean;
  awardKind: "BADGE" | "CERTIFICATE" | null;
  catalogListed: boolean;
  classes: string[];
  modules: Array<{ title: string; description: string; lessons: DemoLesson[] }>;
};

const TF_NL = ["Waar", "Niet waar"];
const TF_TR = ["Doğru", "Yanlış"];

export const demoCourses: readonly DemoCourse[] = [
  {
    key: "turks",
    title: "Türkçe okuma-yazma · Turkse taal",
    description: "Lezen en schrijven in het Turks, met het alfabet, korte verhalen en een kruiswoordraadsel. · Türk alfabesi, kısa hikâyeler ve bulmacayla Türkçe okuma-yazma.",
    published: true,
    awardKind: "BADGE",
    catalogListed: false,
    classes: ["g34", "g56", "brug", "tieners"],
    modules: [
      {
        title: "Alfabe ve sesler · Alfabet en klanken",
        description: "De 29 letters van het Turkse alfabet. · Türk alfabesinin 29 harfi.",
        lessons: [
          {
            title: "Türk alfabesi: 29 harf",
            type: "TEXT",
            text: "Türk alfabesinde 29 harf vardır: 8 ünlü (a, e, ı, i, o, ö, u, ü) ve 21 ünsüz.\n\nQ, W ve X harfleri Türkçede kullanılmaz. Ç, Ğ, I, Ö, Ş ve Ü ise Hollandacada yoktur.\n\nHet Turkse alfabet heeft 29 letters: 8 klinkers en 21 medeklinkers. De letters Q, W en X komen in het Turks niet voor.",
          },
          {
            title: "TDK Sözlük'te kelime ara",
            type: "LINK",
            url: "https://sozluk.gov.tr/",
          },
          {
            title: "Alfabe quizi",
            type: "QUIZ",
            teacher: "elif",
            quiz: {
              kind: "QUIZ",
              minimumScore: null,
              maxAttempts: null,
              questions: [
                { prompt: "Türk alfabesinde kaç harf vardır?", options: ["26", "28", "29", "31"], correctIndex: 2 },
                { type: "MULTIPLE", prompt: "Hangileri ünlü harftir? (birden fazla seç)", options: ["ö", "k", "ı", "ü", "ş"], correctIndexes: [0, 2, 3] },
                { type: "TRUE_FALSE", prompt: "W harfi Türkçede kullanılır.", options: TF_TR, correctIndex: 1 },
                { prompt: "\"Okul\" kelimesi kaç heceden oluşur?", options: ["1", "2", "3"], correctIndex: 1 },
                { type: "OPEN", prompt: "İçinde \"ğ\" harfi olan iki kelime yaz.", modelAnswer: "Örneğin: dağ, öğretmen, yağmur, ağaç." },
              ],
            },
          },
        ],
      },
      {
        title: "Okuma ve yazma · Lezen en schrijven",
        description: "Een kort verhaal, een schrijfopdracht en een kruiswoordraadsel. · Kısa bir hikâye, bir yazma ödevi ve bir bulmaca.",
        lessons: [
          {
            title: "Hikâye: Pazar sabahı",
            type: "TEXT",
            text: "Pazar sabahı Zehra erkenden uyandı. Annesi kahvaltıya simit, peynir ve zeytin hazırlamıştı. Kahvaltıdan sonra Zehra çantasını aldı ve hafta sonu okuluna gitti.\n\nOkulda öğretmeni Elif Hanım onlara yeni bir kitap okudu. Kitap, denizi çok seven küçük bir martı hakkındaydı.\n\nOp zondagochtend gaat Zehra naar de weekendschool. Juf Elif leest een nieuw boek voor over een meeuw die van de zee houdt.",
          },
          {
            title: "Kendini tanıt (5 cümle)",
            type: "TASK",
            teacher: "elif",
            text: "Kendini beş cümleyle tanıt: adın, yaşın, ailen, en sevdiğin yemek ve hobin. · Stel jezelf in vijf Turkse zinnen voor: naam, leeftijd, familie, lievelingseten en hobby.",
            criteria: ["Beş tam cümle var", "Büyük harf ve nokta doğru kullanılmış", "Konu dışına çıkılmamış"],
          },
          {
            title: "Okul bulmacası",
            type: "QUIZ",
            teacher: "elif",
            quiz: {
              kind: "CROSSWORD",
              minimumScore: 50,
              maxAttempts: null,
              questions: [
                { type: "WORD", prompt: "Her gün içinde ders yaptığımız oda", word: "sınıf" },
                { type: "WORD", prompt: "Bize ders anlatan kişi", word: "öğretmen" },
                { type: "WORD", prompt: "Sayfaları olan, okuduğumuz şey", word: "kitap" },
                { type: "WORD", prompt: "İçine yazı yazdığımız ince kitap", word: "defter" },
                { type: "WORD", prompt: "Yazmak için kullanırız", word: "kalem" },
                { type: "WORD", prompt: "Hafta sonu gittiğimiz yer", word: "okul" },
              ],
            },
          },
        ],
      },
    ],
  },
  {
    key: "rekenen",
    title: "Rekenen en wiskunde · Matematik",
    description: "Breuken, procenten en een toets om te laten zien wat je kunt. · Kesirler, yüzdeler ve öğrendiklerini gösterdiğin bir sınav.",
    published: true,
    awardKind: "BADGE",
    catalogListed: false,
    classes: ["g56", "brug", "tieners"],
    modules: [
      {
        title: "Breuken · Kesirler",
        description: "Wat is een breuk en hoe vergelijk je breuken? · Kesir nedir, kesirler nasıl karşılaştırılır?",
        lessons: [
          {
            title: "Wat is een breuk?",
            type: "TEXT",
            text: "Een breuk is een deel van een geheel. In 3/4 is 4 de noemer (in hoeveel stukken het geheel is verdeeld) en 3 de teller (hoeveel stukken je hebt).\n\nKesir, bir bütünün parçasıdır. 3/4 kesrinde 4 payda, 3 paydır.\n\nTip: breuken met dezelfde noemer vergelijk je door naar de teller te kijken.",
          },
          {
            title: "Uitleg over breuken (Wikipedia)",
            type: "LINK",
            url: "https://nl.wikipedia.org/wiki/Breuk_(wiskunde)",
          },
          {
            title: "Quiz breuken",
            type: "QUIZ",
            teacher: "murat",
            quiz: {
              kind: "QUIZ",
              minimumScore: 60,
              maxAttempts: null,
              questions: [
                { prompt: "Welke breuk is het grootst?", options: ["1/4", "2/4", "3/4"], correctIndex: 2 },
                { type: "TRUE_FALSE", prompt: "1/2 is evenveel als 2/4.", options: TF_NL, correctIndex: 0 },
                { type: "MULTIPLE", prompt: "Welke breuken zijn gelijk aan 1/2? (kies er meer)", options: ["2/4", "3/6", "2/3", "5/10"], correctIndexes: [0, 1, 3] },
                { prompt: "Hoeveel is 1/4 + 1/4?", options: ["1/8", "2/8", "1/2", "2/2"], correctIndex: 2 },
                { prompt: "Een pizza heeft 8 stukken. Je eet er 3. Welk deel heb je gegeten?", options: ["3/5", "3/8", "5/8", "8/3"], correctIndex: 1 },
              ],
            },
          },
        ],
      },
      {
        title: "Procenten · Yüzdeler",
        description: "Rekenen met procenten in het dagelijks leven. · Günlük hayatta yüzde hesabı.",
        lessons: [
          {
            title: "Procenten in de winkel",
            type: "TEXT",
            text: "Procent betekent 'per honderd'. 25% korting op een jas van € 40 is € 10 korting, want 25 van de 100 is een kwart.\n\nYüzde, 'yüzde kaç' demektir. 40 avroluk bir montta %25 indirim, 10 avro indirimdir.",
          },
          {
            title: "Oefenquiz procenten",
            type: "QUIZ",
            teacher: "murat",
            quiz: {
              kind: "QUIZ",
              minimumScore: null,
              maxAttempts: null,
              questions: [
                { prompt: "Hoeveel is 50% van 30?", options: ["10", "15", "20", "25"], correctIndex: 1 },
                { prompt: "Hoeveel is 10% van 250?", options: ["2,5", "25", "250", "10"], correctIndex: 1 },
                { type: "TRUE_FALSE", prompt: "75% is hetzelfde als 3/4.", options: TF_NL, correctIndex: 0 },
                { prompt: "Een fiets kost € 200 en krijgt 20% korting. Wat betaal je?", options: ["€ 160", "€ 180", "€ 140", "€ 120"], correctIndex: 0 },
              ],
            },
          },
        ],
      },
      {
        title: "Toets · Sınav",
        description: "Toets over breuken en procenten. Je hebt 3 pogingen. · Kesirler ve yüzdeler sınavı, 3 deneme hakkın var.",
        lessons: [
          {
            title: "Toets breuken en procenten",
            type: "QUIZ",
            teacher: "murat",
            quiz: {
              kind: "TEST",
              minimumScore: 60,
              maxAttempts: 3,
              questions: [
                { prompt: "Welke breuk is gelijk aan 0,5?", options: ["1/5", "1/2", "5/1", "2/5"], correctIndex: 1 },
                { prompt: "Hoeveel is 25% van 80?", options: ["20", "25", "40", "8"], correctIndex: 0 },
                { type: "TRUE_FALSE", prompt: "2/3 is groter dan 3/4.", options: TF_NL, correctIndex: 1 },
                { type: "MULTIPLE", prompt: "Welke getallen zijn gelijk aan een kwart? (kies er meer)", options: ["1/4", "25%", "0,4", "0,25"], correctIndexes: [0, 1, 3] },
                { prompt: "Hoeveel is 3/5 van 20?", options: ["6", "10", "12", "15"], correctIndex: 2 },
                { type: "OPEN", prompt: "Leg in je eigen woorden uit hoe je 15% van € 60 uitrekent.", modelAnswer: "10% is € 6, 5% is € 3, dus 15% is € 9." },
              ],
            },
          },
        ],
      },
    ],
  },
  {
    key: "nederlands",
    title: "Nederlands en begrijpend lezen · Hollandaca",
    description: "Woordenschat en begrijpend lezen als steun voor de basisschool. · Okul derslerine destek için kelime bilgisi ve okuduğunu anlama.",
    published: true,
    awardKind: "CERTIFICATE",
    catalogListed: false,
    classes: ["g34", "g56"],
    modules: [
      {
        title: "Woordenschat · Kelime bilgisi",
        description: "Nieuwe woorden rond school en thuis. · Okul ve ev ile ilgili yeni kelimeler.",
        lessons: [
          {
            title: "Woorden rond school",
            type: "TEXT",
            text: "de klas · sınıf\nhet schrift · defter\nde leraar · öğretmen\nhet potlood · kurşun kalem\nde gum · silgi\nde pauze · teneffüs\n\nOefen de woorden hardop met iemand thuis.",
          },
          {
            title: "Woordenquiz",
            type: "QUIZ",
            teacher: "zeynep",
            quiz: {
              kind: "QUIZ",
              minimumScore: null,
              maxAttempts: null,
              questions: [
                { prompt: "Wat is 'silgi' in het Nederlands?", options: ["de gum", "het potlood", "de liniaal"], correctIndex: 0 },
                { prompt: "Welk lidwoord hoort bij 'schrift'?", options: ["de", "het"], correctIndex: 1 },
                { type: "TRUE_FALSE", prompt: "'Teneffüs' betekent 'pauze'.", options: TF_NL, correctIndex: 0 },
                { type: "MULTIPLE", prompt: "Welke woorden zijn de-woorden? (kies er meer)", options: ["klas", "potlood", "leraar", "gum"], correctIndexes: [0, 2, 3] },
              ],
            },
          },
        ],
      },
      {
        title: "Begrijpend lezen · Okuduğunu anlama",
        description: "Een verhaal lezen en er vragen over beantwoorden. · Bir hikâye oku ve soruları cevapla.",
        lessons: [
          {
            title: "Verhaal: de verjaardag van opa",
            type: "TEXT",
            text: "Zaterdag is opa Mehmet jarig. Hij wordt zeventig. Ela en haar broer Kerem maken samen een grote taart met aardbeien. Mama zet thee in de grote theepot.\n\n's Middags komen alle neven en nichten. Opa vertelt over de tijd dat hij als jonge man naar Nederland kwam. Iedereen luistert stil.",
          },
          {
            title: "Schrijf een kaartje aan opa",
            type: "TASK",
            teacher: "zeynep",
            text: "Schrijf een verjaardagskaartje aan opa Mehmet van minstens drie zinnen. · Mehmet dedeye en az üç cümlelik bir doğum günü kartı yaz.",
            criteria: ["Minstens drie zinnen", "Begint met een aanhef (Lieve opa, ...)", "Hoofdletters en punten kloppen"],
          },
          {
            title: "Vragen bij het verhaal",
            type: "QUIZ",
            teacher: "zeynep",
            quiz: {
              kind: "QUIZ",
              minimumScore: 50,
              maxAttempts: null,
              questions: [
                { prompt: "Hoe oud wordt opa Mehmet?", options: ["60", "70", "75", "80"], correctIndex: 1 },
                { prompt: "Wat zit er op de taart?", options: ["Kersen", "Bananen", "Aardbeien"], correctIndex: 2 },
                { type: "TRUE_FALSE", prompt: "Mama zet koffie.", options: TF_NL, correctIndex: 1 },
                { type: "OPEN", prompt: "Waarom luistert iedereen stil naar opa, denk je?", modelAnswer: "Omdat zijn verhaal over vroeger bijzonder en belangrijk is voor de familie." },
              ],
            },
          },
        ],
      },
    ],
  },
  {
    key: "geschiedenis",
    title: "Geschiedenis en cultuur · Tarih ve kültür",
    description: "Feestdagen, de geschiedenis van de Turkse migratie en een afsluitend examen. · Bayramlar, Türk göç tarihi ve bir final sınavı.",
    published: true,
    awardKind: "CERTIFICATE",
    catalogListed: true,
    classes: ["brug", "tieners"],
    modules: [
      {
        title: "Bayramlar · Feestdagen",
        description: "Religieuze en nationale feestdagen. · Dini ve millî bayramlar.",
        lessons: [
          {
            title: "Millî ve dinî bayramlar",
            type: "TEXT",
            text: "23 Nisan Ulusal Egemenlik ve Çocuk Bayramı, dünyada çocuklara armağan edilen ilk bayramdır (1920'de kurulan Türkiye Büyük Millet Meclisi'nin açılış günü).\n\nRamazan Bayramı üç gün, Kurban Bayramı dört gün sürer.\n\nOp 23 april vieren kinderen in Turkije het Kinderfeest. Het Suikerfeest duurt drie dagen, het Offerfeest vier.",
          },
          {
            title: "Ramazan Bayramı (Vikipedi)",
            type: "LINK",
            url: "https://tr.wikipedia.org/wiki/Ramazan_Bayram%C4%B1",
          },
          {
            title: "Bayram quizi",
            type: "QUIZ",
            teacher: "zeynep",
            quiz: {
              kind: "QUIZ",
              minimumScore: 60,
              maxAttempts: null,
              questions: [
                { prompt: "23 Nisan hangi bayramdır?", options: ["Cumhuriyet Bayramı", "Ulusal Egemenlik ve Çocuk Bayramı", "Zafer Bayramı"], correctIndex: 1 },
                { prompt: "Kurban Bayramı kaç gün sürer?", options: ["2", "3", "4", "5"], correctIndex: 2 },
                { type: "TRUE_FALSE", prompt: "Ramazan Bayramı üç gün sürer.", options: TF_TR, correctIndex: 0 },
                { type: "MULTIPLE", prompt: "Hangileri millî bayramdır? (birden fazla seç)", options: ["23 Nisan", "Kurban Bayramı", "29 Ekim", "19 Mayıs"], correctIndexes: [0, 2, 3] },
              ],
            },
          },
        ],
      },
      {
        title: "Göç tarihi · Migratiegeschiedenis",
        description: "Zestig jaar Turkse gemeenschap in Nederland en België. · Hollanda ve Belçika'da altmış yıllık Türk toplumu.",
        lessons: [
          {
            title: "1964: het wervingsakkoord",
            type: "TEXT",
            text: "In 1964 sloten Nederland en België een wervingsakkoord met Turkije. Duizenden jonge mannen kwamen werken in fabrieken en mijnen. Later volgden hun gezinnen.\n\n1964 yılında Hollanda ve Belçika, Türkiye ile işçi alım anlaşması imzaladı. Binlerce genç fabrikalarda ve madenlerde çalışmaya geldi; daha sonra aileleri de geldi.\n\nVandaag wonen er in Nederland en België samen meer dan een half miljoen mensen met Turkse wortels.",
          },
          {
            title: "Interview met een (groot)ouder",
            type: "TASK",
            teacher: "zeynep",
            text: "Interview een ouder of grootouder over hun eerste jaren in Nederland of België. Schrijf vijf vragen en de antwoorden op. · Annenle, babanla veya büyükannen/büyükbabanla ilk yılları hakkında röportaj yap.",
            criteria: ["Vijf vragen met antwoorden", "Minstens één concreet jaartal of plaats", "Eigen afsluitende zin: wat vond je verrassend?"],
          },
        ],
      },
      {
        title: "Examen · Final sınavı",
        description: "Afsluitend examen. Je hebt 2 pogingen en hebt 70% nodig. · Final sınavı: 2 deneme hakkı, geçme notu %70.",
        lessons: [
          {
            title: "Examen geschiedenis en cultuur",
            type: "QUIZ",
            teacher: "zeynep",
            quiz: {
              kind: "EXAM",
              minimumScore: 70,
              maxAttempts: 2,
              questions: [
                { prompt: "In welk jaar sloten Nederland en Turkije het wervingsakkoord?", options: ["1956", "1964", "1971", "1983"], correctIndex: 1 },
                { type: "TRUE_FALSE", prompt: "België sloot in hetzelfde jaar een akkoord met Turkije.", options: TF_NL, correctIndex: 0 },
                { prompt: "Hoeveel dagen duurt het Offerfeest?", options: ["2", "3", "4"], correctIndex: 2 },
                { type: "MULTIPLE", prompt: "Waar werkten veel eerste migranten? (kies er meer)", options: ["Fabrieken", "Mijnen", "Banken", "Ziekenhuizen als arts"], correctIndexes: [0, 1] },
                { prompt: "Wat wordt er op 23 april gevierd?", options: ["Kinderfeest", "Republiekdag", "Nieuwjaar"], correctIndex: 0 },
                { type: "TRUE_FALSE", prompt: "De gezinnen kwamen meestal tegelijk met de eerste arbeiders mee.", options: TF_NL, correctIndex: 1 },
                { prompt: "Welk feest volgt op de vastenmaand?", options: ["Offerfeest", "Suikerfeest", "Kinderfeest"], correctIndex: 1 },
                { type: "OPEN", prompt: "Noem één ding uit je interview dat je verraste, en leg uit waarom.", modelAnswer: "Een eigen voorbeeld met uitleg, bijvoorbeeld hoe koud de eerste winter was." },
              ],
            },
          },
        ],
      },
    ],
  },
  {
    key: "natuur",
    title: "Natuur en techniek · Fen bilgisi (concept)",
    description: "Nog in opbouw: de leraar werkt aan deze cursus. · Hazırlık aşamasında: öğretmen bu kurs üzerinde çalışıyor.",
    published: false,
    awardKind: null,
    catalogListed: false,
    classes: [],
    modules: [
      {
        title: "De waterkringloop · Su döngüsü",
        description: "Verdampen, wolken en regen. · Buharlaşma, bulutlar ve yağmur.",
        lessons: [
          {
            title: "Van zee naar wolk",
            type: "TEXT",
            text: "De zon verwarmt het water van de zee. Het water verdampt en stijgt op. Hoog in de lucht koelt het af en vormt wolken.\n\nGüneş deniz suyunu ısıtır, su buharlaşır ve bulut olur.",
          },
          {
            title: "Van wolk naar regen",
            type: "TEXT",
            text: "Als de druppels in een wolk te zwaar worden, valt het als regen of sneeuw. Het water stroomt via rivieren terug naar zee.",
          },
        ],
      },
    ],
  },
];

/** Canned answers learners give to open questions and tasks; picked by the learner's position. */
export const demoOpenAnswers: readonly string[] = [
  "dağ ve öğretmen",
  "Ik reken eerst 10% uit en tel daar de helft van op.",
  "Omdat opa vertelt hoe het vroeger was en dat is bijzonder.",
  "Mijn opa vertelde dat de eerste winter heel koud was. Dat wist ik niet.",
  "yağmur, ağaç",
];

export const demoTaskAnswers: readonly string[] = [
  "Benim adım {first}. {age} yaşındayım. Annem, babam ve bir kardeşim var. En sevdiğim yemek mantı. Hobim futbol oynamak.",
  "Lieve opa, gefeliciteerd met je verjaardag! Ik hoop dat je een mooie dag hebt. Liefs van {first}.",
  "1. Wanneer kwam u naar Nederland? In 1969, naar Rotterdam. 2. Waar werkte u? In een scheepswerf. 3. Wat was moeilijk? De taal. 4. Wat was mooi? De collega's. 5. Mist u Turkije? Soms. Verrassend vond ik dat opa geen Nederlands sprak toen hij kwam.",
];

export const demoTaskFeedback = {
  approved: ["Goed gedaan! · Aferin!", "Mooi geschreven, let nog op de hoofdletters. · Güzel, büyük harflere dikkat et.", "Heel netjes. · Çok düzenli."],
  rejected: "Te kort: schrijf minstens drie volledige zinnen en probeer het opnieuw. · Çok kısa: en az üç tam cümle yaz ve tekrar dene.",
} as const;

/**
 * LMS-140: class badges the teachers hand out. `awardedWeeksAgo` places each grant in the past, so the demo shows
 * every state: forever valid, valid for a year, due for review soon and expired (or renewed after expiry).
 */
export type DemoClassBadge = {
  /** A school in one language fills only the first title and description; the app shows those in both languages. */
  titleNl: string;
  titleTr: string | null;
  descriptionNl: string;
  descriptionTr: string | null;
  icon: "BOOK" | "STAR" | "MOON" | "HEART" | "MEDAL" | "LAMP" | "PEN" | "HANDS";
  grade: "BRONZE" | "SILVER" | "GOLD";
  validityMonths: number | null;
  teacher: string;
  classes: string[];
  /** Share of the learners in those classes who have it, from the most active down. */
  share: number;
  awardedWeeksAgo: number;
  /** Learners (by position among the receivers) whose expired grant the teacher already approved again. */
  renewedEvery?: number;
  notes?: string[];
};

export const demoClassBadges: readonly DemoClassBadge[] = [
  {
    titleNl: "Surah Al-Fatiha uit het hoofd", titleTr: "Fatiha suresi ezber",
    descriptionNl: "Kan de Fatiha foutloos opzeggen.", descriptionTr: "Fatiha suresini hatasız okuyabilir.",
    icon: "BOOK", grade: "BRONZE", validityMonths: null, teacher: "elif", classes: ["g34", "g56"], share: 0.8, awardedWeeksAgo: 8,
  },
  {
    titleNl: "Ayat al-Kursi uit het hoofd", titleTr: "Ayetel Kürsi ezber",
    descriptionNl: "Kent Ayat al-Kursi uit het hoofd. Elk jaar opnieuw opzeggen bij de leraar.", descriptionTr: "Ayetel Kürsi'yi ezbere bilir. Her yıl öğretmene yeniden okunur.",
    icon: "STAR", grade: "GOLD", validityMonths: 12, teacher: "zeynep", classes: ["brug", "tieners"], share: 0.5, awardedWeeksAgo: 5,
  },
  {
    titleNl: "Dua voor en na het eten", titleTr: "Yemek duası",
    descriptionNl: "Kent de dua voor en na het eten.", descriptionTr: "Yemekten önce ve sonra okunan duayı bilir.",
    icon: "HANDS", grade: "BRONZE", validityMonths: 12, teacher: "elif", classes: ["g34"], share: 1, awardedWeeksAgo: 3,
  },
  {
    titleNl: "Gebedsdua's", titleTr: "Namaz duaları",
    descriptionNl: "Kent Subhanaka, Attahiyyatu en Salli-Barik. Elke drie maanden opnieuw controleren.", descriptionTr: "Sübhaneke, Ettehiyyatü ve Salli-Barik dualarını bilir. Üç ayda bir kontrol edilir.",
    icon: "MOON", grade: "SILVER", validityMonths: 3, teacher: "murat", classes: ["g56", "brug"], share: 0.6, awardedWeeksAgo: 11,
  },
  {
    titleNl: "Surah Al-Ikhlas en Al-Falaq", titleTr: "İhlas ve Felak sureleri",
    descriptionNl: "Kent beide korte surahs uit het hoofd; elke twee maanden herhalen.", descriptionTr: "İki kısa sureyi ezbere bilir; iki ayda bir tekrar edilir.",
    icon: "LAMP", grade: "SILVER", validityMonths: 2, teacher: "elif", classes: ["g34", "g56"], share: 0.5, awardedWeeksAgo: 10, renewedEvery: 2,
  },
  {
    titleNl: "Behulpzaam in de klas", titleTr: "Sınıfta yardımsever",
    descriptionNl: "Helpt klasgenoten en de leraar.", descriptionTr: "Sınıf arkadaşlarına ve öğretmene yardım eder.",
    icon: "HEART", grade: "BRONZE", validityMonths: null, teacher: "zeynep", classes: ["g34", "brug", "tieners"], share: 0.3, awardedWeeksAgo: 2,
    notes: ["Hielp bij het opruimen na het iftar-feest", "Legde een klasgenoot de oefening uit", "Zette elke week de stoelen klaar"],
  },
];

/** LMS-166: weekly lessons in the Klasboek, oldest first; the last one is planned for next weekend. */
export type DemoClassbookLesson = { topic: string; summary: string; homework: string | null };

export const demoClassbookLessons: readonly DemoClassbookLesson[] = [
  { topic: "Kennismaking en klasafspraken · Tanışma", summary: "Elkaar leren kennen, klasafspraken gemaakt en het programma van het schooljaar overlopen.", homework: "Vraag thuis welke soera je ouders als eerste leerden." },
  { topic: "Het alfabet: elif tot dal · Elif-Ba", summary: "Letters elif, be, te, se, cim, ha, hı en dal geoefend, eerst los en dan in korte woorden.", homework: "Schrijf elke letter vijf keer in je schrift." },
  { topic: "Soera Al-Fatiha · Fatiha suresi", summary: "Samen gereciteerd en de betekenis per vers besproken.\nIedereen las één vers alleen voor.", homework: "Al-Fatiha uit het hoofd leren tot vers 4." },
  { topic: "Wudu (kleine wassing) · Abdest", summary: "De stappen van de wassing voorgedaan en in kleine groepjes geoefend.", homework: null },
  { topic: "Soera Al-Ikhlas · İhlas suresi", summary: "Recitatie met aandacht voor de uitspraak van de letter ha. Verhaal over de openbaring verteld.", homework: "Al-Ikhlas drie keer per dag herhalen." },
  { topic: "Profeetverhalen: Nuh (as) · Nuh peygamber", summary: "Het verhaal van de ark verteld en besproken wat geduld betekent. Tekening gemaakt.", homework: "Vertel het verhaal thuis na en maak de tekening af." },
  { topic: "Het gebed: houdingen · Namaz", summary: "De houdingen van het gebed geoefend: staan, buigen, neerknielen en zitten.", homework: "Oefen thuis één rakat met je ouders." },
  { topic: "Soera Al-Falaq · Felak suresi", summary: "Nieuwe soera ingeleid, eerst luisteren en daarna in koor herhalen.", homework: "De eerste drie verzen van Al-Falaq leren." },
  { topic: "Goede manieren: groeten en danken · Selamlaşma", summary: "Rollenspel over groeten, danken en sorry zeggen, met de Turkse en Arabische woorden.", homework: null },
  { topic: "Herhaling en kleine toets · Tekrar", summary: "Alle soera's van deze periode herhaald en een korte mondelinge toets afgenomen.", homework: "Oefen de soera waar je nog twijfelt." },
  { topic: "Soera An-Nas · Nas suresi", summary: "Samen gereciteerd en de betekenis besproken.", homework: "An-Nas helemaal uit het hoofd leren." },
  { topic: "Ramadan voorbereiden · Ramazan", summary: "", homework: null },
];

/** Texts the seed writes around the content: attendance notes, the learner's label and one reported problem. */
export type DemoTexts = {
  learnerTitle: string;
  lateNote: string;
  excusedNote: string;
  feedback: {
    /** Key of the teacher who reports it. */
    author: string;
    language: "nl" | "tr";
    title: string;
    description: string;
    stepsToReproduce: string;
    expected: string;
    actual: string;
    comment: string;
  };
};

/** Everything the seed needs to build one school. The staff has the keys `directeur` and `beheer`; the other keys are free. */
export type DemoSchool = {
  name: string;
  slug: string;
  emailDomain: string;
  staff: readonly DemoStaff[];
  classes: readonly DemoClass[];
  learners: readonly DemoLearner[];
  courses: readonly DemoCourse[];
  /** Answers to an open question, by its prompt; other open questions get one of `openAnswers`. */
  openAnswersByPrompt?: Readonly<Record<string, readonly string[]>>;
  openAnswers: readonly string[];
  taskAnswers: readonly string[];
  taskFeedback: { approved: readonly string[]; rejected: string };
  classBadges: readonly DemoClassBadge[];
  classbookLessons: readonly DemoClassbookLesson[];
  texts: DemoTexts;
};

export const yildizSchool: DemoSchool = {
  ...DEMO_SCHOOL,
  staff: demoStaff,
  classes: demoClasses,
  learners: demoLearners,
  courses: demoCourses,
  openAnswers: demoOpenAnswers,
  taskAnswers: demoTaskAnswers,
  taskFeedback: demoTaskFeedback,
  classBadges: demoClassBadges,
  classbookLessons: demoClassbookLessons,
  texts: {
    learnerTitle: "Leerling · Öğrenci",
    lateNote: "Kwam 10 minuten te laat · 10 dakika geç geldi",
    excusedNote: "Ziek gemeld door ouders · Veli hasta olduğunu bildirdi",
    feedback: {
      author: "elif",
      language: "nl",
      title: "Quiz telt een goed antwoord als fout",
      description: "In de quiz na de les kiest een leerling het juiste antwoord, maar de quiz zegt \"Niet juist\".",
      stepsToReproduce: "1. Open de quiz in de les.\n2. Beantwoord vraag 1 en 2.\n3. Kies bij vraag 3 het juiste antwoord.",
      expected: "Dat het antwoord goed gerekend wordt.",
      actual: "De quiz zegt \"Niet juist\" en de leerling krijgt geen punt.",
      comment: "Het gebeurt ook in Groep 5-6, bij twee leerlingen.",
    },
  },
};
