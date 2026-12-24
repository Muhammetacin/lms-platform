/** Demo school with every text in Dutch. All names and addresses are fictitious; see demo-seed-content.ts. */
import { demoLearnerAccounts, type DemoSchool } from "./demo-seed-content.ts";

const emailDomain = "zonnewijzer.example.com";
const mail = (local: string) => `${local}@${emailDomain}`;
const TRUE_FALSE = ["Waar", "Niet waar"];

export const zonnewijzerSchool: DemoSchool = {
  name: "School De Zonnewijzer (demo)",
  slug: "demo-school-de-zonnewijzer",
  emailDomain,
  staff: [
    { key: "directeur", name: "Marijke Verhoeven", email: mail("directeur"), role: "OWNER", jobTitle: "Directeur" },
    { key: "beheer", name: "Pieter Dekker", email: mail("beheer"), role: "ADMIN", jobTitle: "Schoolbeheerder" },
    { key: "sanne", name: "Sanne Willems", email: mail("sanne.willems"), role: "COACH", jobTitle: "Leraar Nederlands", department: "Nederlands" },
    { key: "joris", name: "Joris Hendriks", email: mail("joris.hendriks"), role: "COACH", jobTitle: "Leraar rekenen", department: "Rekenen" },
    { key: "femke", name: "Femke de Graaf", email: mail("femke.degraaf"), role: "COACH", jobTitle: "Leraar aardrijkskunde en geschiedenis", department: "Aardrijkskunde en geschiedenis" },
  ],
  classes: [
    { key: "g34", name: "Groep 3-4 (7-9 jaar)", description: "Zaterdag 10:00-12:30", teachers: ["sanne", "femke"], weekday: 6, startTime: "10:00", ages: [7, 9] },
    { key: "g56", name: "Groep 5-6 (9-11 jaar)", description: "Zaterdag 13:00-15:30", teachers: ["sanne", "joris"], weekday: 6, startTime: "13:00", ages: [9, 11] },
    { key: "brugklas", name: "Brugklas (12-13 jaar)", description: "Zondag 10:00-12:30", teachers: ["joris", "femke"], weekday: 0, startTime: "10:00", ages: [12, 13] },
    { key: "tieners", name: "Tieners (14-16 jaar)", description: "Zondag 13:00-15:30", teachers: ["sanne", "joris", "femke"], weekday: 0, startTime: "13:00", ages: [14, 16] },
  ],
  learners: demoLearnerAccounts([
    ["Daan", "Jansen", "g34"], ["Lotte", "Bakker", "g34"], ["Sem", "Visser", "g34"], ["Noor", "Smit", "g34"], ["Finn", "Mulder", "g34"], ["Saar", "Bos", "g34"],
    ["Bram", "Vos", "g56"], ["Evi", "Peters", "g56"], ["Thijs", "Kuipers", "g56"], ["Fleur", "van Dijk", "g56"], ["Lars", "Meijer", "g56"], ["Tess", "de Boer", "g56"],
    ["Milan", "Hoekstra", "brugklas"], ["Roos", "Koster", "brugklas"], ["Jesse", "Prins", "brugklas"], ["Lynn", "Huisman", "brugklas"], ["Ruben", "Postma", "brugklas"], ["Isa", "Schouten", "brugklas"],
    ["Stijn", "van Leeuwen", "tieners"], ["Anouk", "Brouwer", "tieners"], ["Niels", "Kok", "tieners"], ["Maud", "Verbeek", "tieners"], ["Gijs", "Timmermans", "tieners"], ["Fenna", "Wolters", "tieners"],
  ], emailDomain),
  courses: [
    {
      key: "nederlands",
      title: "Nederlands: lezen en schrijven",
      description: "Lees korte verhalen, schrijf zelf een tekst en los een kruiswoordraadsel op.",
      published: true,
      awardKind: "BADGE",
      catalogListed: false,
      classes: ["g34", "g56", "brugklas", "tieners"],
      modules: [
        {
          title: "Letters en klanken",
          description: "Klinkers, medeklinkers en lettergrepen.",
          lessons: [
            {
              title: "Klinkers en medeklinkers",
              type: "TEXT",
              text: "Het alfabet heeft 26 letters. De letters a, e, i, o en u zijn klinkers. De meeste andere letters zijn medeklinkers. De y klinkt soms als een klinker, zoals in 'baby'.\n\nEen woord bestaat uit lettergrepen. Klap maar mee: ta-fel heeft er twee, o-li-fant heeft er drie.",
            },
            { title: "Zoek een woord op in de Woordenlijst", type: "LINK", url: "https://woordenlijst.org/" },
            {
              title: "Quiz letters en klanken",
              type: "QUIZ",
              teacher: "sanne",
              quiz: {
                kind: "QUIZ",
                minimumScore: null,
                maxAttempts: null,
                questions: [
                  { prompt: "Hoeveel letters heeft het alfabet?", options: ["24", "25", "26", "29"], correctIndex: 2 },
                  { type: "MULTIPLE", prompt: "Welke letters zijn klinkers? (Kies er meer)", options: ["a", "k", "o", "u", "s"], correctIndexes: [0, 2, 3] },
                  { type: "TRUE_FALSE", prompt: "Het woord 'olifant' heeft drie lettergrepen.", options: TRUE_FALSE, correctIndex: 0 },
                  { prompt: "Welk woord is goed geschreven?", options: ["fiets", "viets", "fietz"], correctIndex: 0 },
                  { type: "OPEN", prompt: "Schrijf twee woorden op met de letters 'sch'.", modelAnswer: "Bijvoorbeeld: school, schaap, schoen, schrift." },
                ],
              },
            },
          ],
        },
        {
          title: "Lezen en schrijven",
          description: "Een verhaal, een schrijfopdracht en een kruiswoordraadsel.",
          lessons: [
            {
              title: "Verhaal: de verdwenen want",
              type: "TEXT",
              text: "Noor kwam het schoolplein op met maar één want. 'Ik weet zeker dat ik er twee had,' zei ze tegen Sem.\n\nSamen zochten ze langs het fietsenhok en onder de bankjes. Niets. Toen wees Sem naar de grote kastanjeboom. Op een lage tak hing iets roods. Een ekster had de want meegenomen!\n\nJuf Sanne lachte. 'Die vogel heeft het zeker ook koud.'",
            },
            {
              title: "Stel jezelf voor in vijf zinnen",
              type: "TASK",
              teacher: "sanne",
              text: "Stel jezelf voor in vijf zinnen. Schrijf over je naam, je leeftijd, je familie, je lievelingseten en je hobby.",
              criteria: ["Er staan vijf hele zinnen", "Hoofdletters en punten kloppen", "Alle onderwerpen komen voor"],
              answers: [
                "Ik heet {first}. Ik ben {age} jaar. Ik woon bij mijn ouders en mijn broertje. Mijn lievelingseten is pannenkoeken. In het weekend speel ik voetbal.",
                "Mijn naam is {first} en ik ben {age} jaar. Ik heb twee zussen. Ik eet het liefst lasagne. Ik teken graag dieren. Later wil ik dierenarts worden.",
                "Hallo, ik ben {first}. Ik ben {age} jaar. We hebben thuis een kat die Moos heet. Mijn lievelingseten is soep. Mijn hobby is skaten.",
              ],
            },
            {
              title: "Kruiswoordraadsel: op school",
              type: "QUIZ",
              teacher: "sanne",
              quiz: {
                kind: "CROSSWORD",
                minimumScore: 50,
                maxAttempts: null,
                questions: [
                  { type: "WORD", prompt: "Iemand die lesgeeft", word: "leraar" },
                  { type: "WORD", prompt: "Hierin schrijf je tijdens de les", word: "schrift" },
                  { type: "WORD", prompt: "Hiermee schrijf je, en je kunt het uitgummen", word: "potlood" },
                  { type: "WORD", prompt: "Dan mag je buiten spelen", word: "pauze" },
                  { type: "WORD", prompt: "Hierin neem je je spullen mee naar school", word: "rugzak" },
                  { type: "WORD", prompt: "Een groep leerlingen die samen les krijgt", word: "klas" },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "rekenen",
      title: "Rekenen: breuken en procenten",
      description: "Leer rekenen met breuken en procenten en laat in de toets zien wat je kunt.",
      published: true,
      awardKind: "BADGE",
      catalogListed: false,
      classes: ["g56", "brugklas", "tieners"],
      modules: [
        {
          title: "Breuken",
          description: "Wat is een breuk en hoe vergelijk je breuken?",
          lessons: [
            {
              title: "Wat is een breuk?",
              type: "TEXT",
              text: "Een breuk is een deel van een geheel. In 3/4 is 4 de noemer: het geheel is verdeeld in vier gelijke stukken. De 3 is de teller: je hebt drie van die stukken.\n\nHebben twee breuken dezelfde noemer? Dan is de breuk met de grootste teller het grootst. Dus 3/4 is meer dan 2/4.",
            },
            { title: "Meer uitleg over breuken (Wikipedia)", type: "LINK", url: "https://nl.wikipedia.org/wiki/Breuk_(wiskunde)" },
            {
              title: "Quiz breuken",
              type: "QUIZ",
              teacher: "joris",
              quiz: {
                kind: "QUIZ",
                minimumScore: 60,
                maxAttempts: null,
                questions: [
                  { prompt: "Welke breuk is het grootst?", options: ["1/5", "2/5", "4/5"], correctIndex: 2 },
                  { type: "TRUE_FALSE", prompt: "1/2 is evenveel als 2/4.", options: TRUE_FALSE, correctIndex: 0 },
                  { type: "MULTIPLE", prompt: "Welke breuken zijn gelijk aan 1/3? (Kies er meer)", options: ["2/6", "3/9", "2/3", "4/12"], correctIndexes: [0, 1, 3] },
                  { prompt: "Hoeveel is 1/4 + 2/4?", options: ["3/8", "3/4", "2/4", "1"], correctIndex: 1 },
                  { prompt: "Een taart heeft 8 stukken. Er zijn er 3 opgegeten. Welk deel is er nog over?", options: ["3/8", "5/8", "3/5", "8/5"], correctIndex: 1 },
                ],
              },
            },
          ],
        },
        {
          title: "Procenten",
          description: "Rekenen met procenten in de winkel en thuis.",
          lessons: [
            {
              title: "Korting in de winkel",
              type: "TEXT",
              text: "Procent betekent 'per honderd'. 25% is 25 van de 100, en dat is een kwart.\n\nEen jas kost € 40 en je krijgt 25% korting. Een kwart van € 40 is € 10. Je betaalt dus € 30.",
            },
            {
              title: "Oefenquiz procenten",
              type: "QUIZ",
              teacher: "joris",
              quiz: {
                kind: "QUIZ",
                minimumScore: null,
                maxAttempts: null,
                questions: [
                  { prompt: "Hoeveel is 50% van 60?", options: ["15", "20", "30", "50"], correctIndex: 2 },
                  { prompt: "Hoeveel is 10% van 350?", options: ["3,5", "35", "10", "70"], correctIndex: 1 },
                  { type: "TRUE_FALSE", prompt: "75% is hetzelfde als 3/4.", options: TRUE_FALSE, correctIndex: 0 },
                  { prompt: "Een fiets kost € 200 en je krijgt 20% korting. Wat betaal je?", options: ["€ 160", "€ 180", "€ 140", "€ 120"], correctIndex: 0 },
                ],
              },
            },
          ],
        },
        {
          title: "Toets",
          description: "Toets over breuken en procenten. Je hebt drie pogingen.",
          lessons: [
            {
              title: "Toets breuken en procenten",
              type: "QUIZ",
              teacher: "joris",
              quiz: {
                kind: "TEST",
                minimumScore: 60,
                maxAttempts: 3,
                questions: [
                  { prompt: "Welke breuk is gelijk aan 0,5?", options: ["1/5", "1/2", "5/1", "2/5"], correctIndex: 1 },
                  { prompt: "Hoeveel is 25% van 80?", options: ["20", "25", "40", "8"], correctIndex: 0 },
                  { type: "TRUE_FALSE", prompt: "2/3 is groter dan 3/4.", options: TRUE_FALSE, correctIndex: 1 },
                  { type: "MULTIPLE", prompt: "Welke getallen zijn gelijk aan een kwart? (Kies er meer)", options: ["1/4", "25%", "0,4", "0,25"], correctIndexes: [0, 1, 3] },
                  { prompt: "Hoeveel is 3/5 van 20?", options: ["6", "10", "12", "15"], correctIndex: 2 },
                  { type: "OPEN", prompt: "Leg in je eigen woorden uit hoe je 15% van € 60 uitrekent.", modelAnswer: "10% is € 6 en 5% is € 3, dus 15% is € 9." },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "begrijpend-lezen",
      title: "Woordenschat en begrijpend lezen",
      description: "Leer nieuwe woorden en beantwoord vragen over een verhaal.",
      published: true,
      awardKind: "CERTIFICATE",
      catalogListed: false,
      classes: ["g34", "g56"],
      modules: [
        {
          title: "Woordenschat",
          description: "Nieuwe woorden over het weer en de seizoenen.",
          lessons: [
            {
              title: "Woorden over het weer",
              type: "TEXT",
              text: "de storm: heel harde wind\nde mist: een wolk vlak boven de grond\nde hagel: ijskorreltjes die uit de lucht vallen\nde dooi: het smelten van sneeuw en ijs\nhet seizoen: lente, zomer, herfst of winter\n\nMaak met elk woord een zin en lees die hardop voor.",
            },
            {
              title: "Woordenquiz",
              type: "QUIZ",
              teacher: "sanne",
              quiz: {
                kind: "QUIZ",
                minimumScore: null,
                maxAttempts: null,
                questions: [
                  { prompt: "Wat is dooi?", options: ["Smeltende sneeuw en ijs", "Harde wind", "Dikke mist"], correctIndex: 0 },
                  { prompt: "Welk lidwoord hoort bij 'seizoen'?", options: ["de", "het"], correctIndex: 1 },
                  { type: "TRUE_FALSE", prompt: "Hagel bestaat uit korreltjes ijs.", options: TRUE_FALSE, correctIndex: 0 },
                  { type: "MULTIPLE", prompt: "Welke woorden zijn seizoenen? (Kies er meer)", options: ["herfst", "storm", "lente", "winter"], correctIndexes: [0, 2, 3] },
                ],
              },
            },
          ],
        },
        {
          title: "Begrijpend lezen",
          description: "Lees het verhaal en beantwoord de vragen.",
          lessons: [
            {
              title: "Verhaal: de verjaardag van opa Kees",
              type: "TEXT",
              text: "Zaterdag wordt opa Kees zeventig. Lotte en haar broer Finn bakken samen een grote taart met aardbeien. Mama zet thee.\n\n's Middags komen alle neven en nichten. Opa vertelt over de strenge winter van 1963, toen hij een klein jongetje was en overal ijs lag. Iedereen luistert stil.",
            },
            {
              title: "Schrijf een kaartje aan opa Kees",
              type: "TASK",
              teacher: "sanne",
              text: "Schrijf een verjaardagskaartje aan opa Kees. Gebruik minstens drie zinnen.",
              criteria: ["Er staan minstens drie zinnen", "Het kaartje begint met een aanhef", "Hoofdletters en punten kloppen"],
              answers: [
                "Lieve opa Kees, gefeliciteerd met je zeventigste verjaardag! Ik hoop dat je een fijne dag hebt. De taart was heel lekker. Liefs, {first}",
                "Beste opa Kees, van harte gefeliciteerd. Je verhaal over het ijs vond ik spannend. Wil je volgende keer weer vertellen? Groetjes van {first}",
              ],
            },
            {
              title: "Vragen bij het verhaal",
              type: "QUIZ",
              teacher: "sanne",
              quiz: {
                kind: "QUIZ",
                minimumScore: 50,
                maxAttempts: null,
                questions: [
                  { prompt: "Hoe oud wordt opa Kees?", options: ["60", "70", "75", "80"], correctIndex: 1 },
                  { prompt: "Wat zit er op de taart?", options: ["Kersen", "Bananen", "Aardbeien"], correctIndex: 2 },
                  { type: "TRUE_FALSE", prompt: "Mama zet koffie.", options: TRUE_FALSE, correctIndex: 1 },
                  { type: "OPEN", prompt: "Waarom luistert iedereen stil naar opa, denk je?", modelAnswer: "Omdat zijn verhaal over vroeger spannend en bijzonder is." },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "nederland",
      title: "Nederland en het water",
      description: "Provincies, dijken en de watersnoodramp van 1953, met een examen aan het eind.",
      published: true,
      awardKind: "CERTIFICATE",
      catalogListed: true,
      classes: ["brugklas", "tieners"],
      modules: [
        {
          title: "Het land",
          description: "Provincies, steden en land onder de zeespiegel.",
          lessons: [
            {
              title: "Twaalf provincies",
              type: "TEXT",
              text: "Nederland heeft twaalf provincies. Amsterdam is de hoofdstad, maar de regering werkt in Den Haag.\n\nOngeveer een kwart van het land ligt onder de zeespiegel. Dijken, duinen en gemalen houden het droog. Een drooggelegd stuk land heet een polder. Flevoland bestaat bijna helemaal uit polders en is sinds 1986 de jongste provincie.",
            },
            { title: "De Deltawerken (Wikipedia)", type: "LINK", url: "https://nl.wikipedia.org/wiki/Deltawerken" },
            {
              title: "Quiz over Nederland",
              type: "QUIZ",
              teacher: "femke",
              quiz: {
                kind: "QUIZ",
                minimumScore: 60,
                maxAttempts: null,
                questions: [
                  { prompt: "Hoeveel provincies heeft Nederland?", options: ["10", "11", "12", "14"], correctIndex: 2 },
                  { prompt: "In welke stad werkt de regering?", options: ["Amsterdam", "Den Haag", "Utrecht"], correctIndex: 1 },
                  { type: "TRUE_FALSE", prompt: "Een polder is een drooggelegd stuk land.", options: TRUE_FALSE, correctIndex: 0 },
                  { type: "MULTIPLE", prompt: "Wat beschermt Nederland tegen het water? (Kies er meer)", options: ["Dijken", "Bergen", "Duinen", "Gemalen"], correctIndexes: [0, 2, 3] },
                ],
              },
            },
          ],
        },
        {
          title: "Leven met water",
          description: "De ramp van 1953 en wat er daarna veranderde.",
          lessons: [
            {
              title: "1953: de watersnoodramp",
              type: "TEXT",
              text: "In de nacht van 31 januari op 1 februari 1953 braken in Zeeland, Zuid-Holland en Noord-Brabant veel dijken door een zware storm. In Nederland kwamen 1.836 mensen om het leven.\n\nDaarna begon de bouw van de Deltawerken: dammen, sluizen en keringen die het land beschermen. In 1997 kwam de Maeslantkering bij Hoek van Holland klaar.",
            },
            {
              title: "Interview over vroeger",
              type: "TASK",
              teacher: "femke",
              text: "Vraag een ouder, grootouder of buur naar een storm, strenge winter of overstroming van vroeger. Schrijf in minstens vijf zinnen op wat je hoorde.",
              criteria: ["Er staan minstens vijf zinnen", "Er staat een jaartal of plaats in", "Je schrijft op wat je verraste"],
              answers: [
                "Ik sprak met mijn oma uit Zierikzee. Zij was zes jaar in 1953. Het water stond tot aan de trap. Ze werden met een boot opgehaald. Het verraste mij dat ze een jaar lang ergens anders moest wonen.",
                "Mijn buurman vertelde over de winter van 1979 in Groningen. De sneeuw lag tot boven de ramen. De wegen waren dicht. Hij ging op ski's naar de bakker. Het verraste mij dat de school een week gesloten was.",
              ],
            },
          ],
        },
        {
          title: "Examen",
          description: "Je hebt twee pogingen en je hebt 70% nodig om te slagen.",
          lessons: [
            {
              title: "Examen Nederland en het water",
              type: "QUIZ",
              teacher: "femke",
              quiz: {
                kind: "EXAM",
                minimumScore: 70,
                maxAttempts: 2,
                questions: [
                  { prompt: "In welk jaar was de watersnoodramp?", options: ["1916", "1945", "1953", "1995"], correctIndex: 2 },
                  { type: "TRUE_FALSE", prompt: "Amsterdam is de hoofdstad van Nederland.", options: TRUE_FALSE, correctIndex: 0 },
                  { prompt: "Welke provincie is de jongste?", options: ["Flevoland", "Drenthe", "Zeeland"], correctIndex: 0 },
                  { type: "MULTIPLE", prompt: "Welke provincies werden in 1953 zwaar getroffen? (Kies er meer)", options: ["Zeeland", "Zuid-Holland", "Limburg", "Drenthe"], correctIndexes: [0, 1] },
                  { prompt: "Hoe heten de dammen en keringen die na 1953 werden gebouwd?", options: ["Zuiderzeewerken", "Deltawerken", "Waddenwerken"], correctIndex: 1 },
                  { type: "TRUE_FALSE", prompt: "Heel Nederland ligt onder de zeespiegel.", options: TRUE_FALSE, correctIndex: 1 },
                  { prompt: "Wat doet een gemaal?", options: ["Water wegpompen", "Schepen bouwen", "Zand opspuiten"], correctIndex: 0 },
                  { type: "OPEN", prompt: "Wat verraste je het meest in je interview? Leg uit waarom.", modelAnswer: "Een eigen voorbeeld met uitleg, bijvoorbeeld hoe hoog het water in huis stond." },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "natuur",
      title: "Natuur: de reis van het water (concept)",
      description: "Nog in opbouw: de leraar werkt aan deze cursus.",
      published: false,
      awardKind: null,
      catalogListed: false,
      classes: [],
      modules: [
        {
          title: "De waterkringloop",
          description: "Verdampen, wolken en regen.",
          lessons: [
            { title: "Van zee naar wolk", type: "TEXT", text: "De zon verwarmt het water van de zee. Het water verdampt en stijgt op. Hoog in de lucht koelt het af en ontstaan er wolken van kleine druppels." },
            { title: "Van wolk naar regen", type: "TEXT", text: "Worden de druppels in een wolk te zwaar, dan vallen ze als regen of sneeuw. Via rivieren stroomt het water terug naar de zee." },
          ],
        },
      ],
    },
  ],
  openAnswersByPrompt: {
    "Schrijf twee woorden op met de letters 'sch'.": ["school en schaap", "schoen, schrift", "schip en schaar", "schommel en schat"],
    "Leg in je eigen woorden uit hoe je 15% van € 60 uitrekent.": ["Ik reken eerst 10% uit, dat is € 6. De helft is € 3. Samen € 9.", "Ik deel 60 door 100 en doe dat keer 15. Dat is € 9.", "10% en 5% apart uitrekenen en optellen: € 6 + € 3 = € 9."],
    "Waarom luistert iedereen stil naar opa, denk je?": ["Omdat het een spannend verhaal is.", "Omdat opa vertelt hoe het vroeger was.", "Omdat ze zelf nog nooit zo'n winter hebben gezien."],
    "Wat verraste je het meest in je interview? Leg uit waarom.": ["Dat het water tot aan de trap stond. Ik dacht dat het alleen op straat lag.", "Dat mijn oma een jaar ergens anders woonde. Dat lijkt me heel lang.", "Dat de school een week dicht was, want dat heb ik nog nooit meegemaakt."],
  },
  openAnswers: ["Ik denk dat samenwerken hier het belangrijkste is."],
  taskAnswers: ["Ik heb de opdracht gemaakt. Eerst heb ik de les gelezen. Daarna schreef ik het in mijn eigen woorden op."],
  taskFeedback: {
    approved: ["Goed gedaan!", "Mooi geschreven. Let nog even op de hoofdletters.", "Heel netjes en duidelijk, knap hoor."],
    rejected: "Dit is nog te kort. Schrijf minstens drie hele zinnen en probeer het opnieuw.",
  },
  classBadges: [
    {
      titleNl: "Tafels van 1 tot en met 10", titleTr: null, descriptionNl: "Kent alle tafels van 1 tot en met 10 uit het hoofd.", descriptionTr: null,
      icon: "BOOK", grade: "BRONZE", validityMonths: null, teacher: "sanne", classes: ["g34", "g56"], share: 0.8, awardedWeeksAgo: 8,
    },
    {
      titleNl: "Topografie van Europa", titleTr: null, descriptionNl: "Wijst alle landen en hoofdsteden van Europa aan. Elk jaar opnieuw laten zien.", descriptionTr: null,
      icon: "STAR", grade: "GOLD", validityMonths: 12, teacher: "femke", classes: ["brugklas", "tieners"], share: 0.5, awardedWeeksAgo: 5,
    },
    {
      titleNl: "Klokkijken", titleTr: null, descriptionNl: "Kan de klok lezen, met wijzers en met cijfers.", descriptionTr: null,
      icon: "LAMP", grade: "BRONZE", validityMonths: 12, teacher: "sanne", classes: ["g34"], share: 1, awardedWeeksAgo: 3,
    },
    {
      titleNl: "Hoofdrekenkampioen", titleTr: null, descriptionNl: "Maakt twintig sommen uit het hoofd in twee minuten. Elke drie maanden opnieuw.", descriptionTr: null,
      icon: "MEDAL", grade: "SILVER", validityMonths: 3, teacher: "joris", classes: ["g56", "brugklas"], share: 0.6, awardedWeeksAgo: 11,
    },
    {
      titleNl: "Vlot voorlezen", titleTr: null, descriptionNl: "Leest een bladzijde duidelijk en vlot voor. Elke twee maanden opnieuw.", descriptionTr: null,
      icon: "PEN", grade: "SILVER", validityMonths: 2, teacher: "sanne", classes: ["g34", "g56"], share: 0.5, awardedWeeksAgo: 10, renewedEvery: 2,
    },
    {
      titleNl: "Behulpzaam in de klas", titleTr: null, descriptionNl: "Helpt klasgenoten en de leraar.", descriptionTr: null,
      icon: "HEART", grade: "BRONZE", validityMonths: null, teacher: "femke", classes: ["g34", "brugklas", "tieners"], share: 0.3, awardedWeeksAgo: 2,
      notes: ["Hielp met opruimen na het schoolfeest", "Legde een klasgenoot geduldig de oefening uit", "Zette elke week de stoelen klaar"],
    },
  ],
  classbookLessons: [
    { topic: "Kennismaking en klasafspraken", summary: "Elkaar leren kennen, samen klasafspraken gemaakt en het programma van het schooljaar bekeken.", homework: "Bespreek de klasafspraken thuis." },
    { topic: "Voorlezen in tweetallen", summary: "In tweetallen een kort verhaal voorgelezen en elkaar een tip en een compliment gegeven.", homework: "Lees thuis tien minuten hardop voor." },
    { topic: "Hoofdrekenen tot 100", summary: "Handige manieren geoefend om uit het hoofd op te tellen en af te trekken.\nIedereen maakte een eigen som voor de klas.", homework: "Maak de tien sommen op het werkblad." },
    { topic: "Kaart van Nederland", summary: "De twaalf provincies op de kaart gezocht en in kleine groepjes geoefend.", homework: null },
    { topic: "Hoofdletters en punten", summary: "Zinnen verbeterd waarin hoofdletters en punten ontbraken en zelf een kort stukje geschreven.", homework: "Schrijf vijf zinnen over je weekend." },
    { topic: "Meten en schatten", summary: "Het lokaal opgemeten met een meetlint. Eerst geschat en daarna gecontroleerd.", homework: "Meet drie dingen in je kamer en schrijf de lengte op." },
    { topic: "Verhalen over vroeger", summary: "Geluisterd naar een verhaal over een dorp aan zee en besproken hoe mensen toen leefden.", homework: "Vraag thuis hoe een schooldag vroeger was." },
    { topic: "Breuken met een taart", summary: "Papieren taarten verdeeld in halven, kwarten en achtsten en de stukken vergeleken.", homework: "Zoek thuis twee voorbeelden van een breuk." },
    { topic: "Samenwerken en luisteren", summary: "Rollenspel gedaan over luisteren, om de beurt praten en sorry zeggen.", homework: null },
    { topic: "Herhaling en korte toets", summary: "Alles van deze periode herhaald en een korte mondelinge toets gedaan.", homework: "Oefen het onderdeel waar je nog twijfelt." },
    { topic: "Een brief schrijven", summary: "De onderdelen van een brief besproken: aanhef, inhoud en afsluiting.", homework: "Schrijf een korte brief aan een familielid." },
    { topic: "Presentatie voorbereiden", summary: "", homework: null },
  ],
  texts: {
    learnerTitle: "Leerling",
    lateNote: "Kwam 10 minuten te laat",
    excusedNote: "Ziek gemeld door ouders",
    feedback: {
      author: "sanne",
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
