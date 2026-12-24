/** Demo school with every text in Turkish. All names and addresses are fictitious; see demo-seed-content.ts. */
import { demoLearnerAccounts, type DemoSchool } from "./demo-seed-content.ts";

const emailDomain = "cinar.example.com";
const mail = (local: string) => `${local}@${emailDomain}`;
const TRUE_FALSE = ["Doğru", "Yanlış"];

export const cinarSchool: DemoSchool = {
  name: "Çınar Okulu (demo)",
  slug: "demo-cinar-okulu",
  emailDomain,
  staff: [
    { key: "directeur", name: "Nermin Aktaş", email: mail("mudur"), role: "OWNER", jobTitle: "Müdür" },
    { key: "beheer", name: "Serkan Toprak", email: mail("yonetici"), role: "ADMIN", jobTitle: "Okul yöneticisi" },
    { key: "gulsum", name: "Gülsüm Erdem", email: mail("gulsum.erdem"), role: "COACH", jobTitle: "Türkçe öğretmeni", department: "Türkçe" },
    { key: "orhan", name: "Orhan Bilgin", email: mail("orhan.bilgin"), role: "COACH", jobTitle: "Matematik öğretmeni", department: "Matematik" },
    { key: "hatice", name: "Hatice Sönmez", email: mail("hatice.sonmez"), role: "COACH", jobTitle: "Din kültürü ve tarih öğretmeni", department: "Din kültürü ve tarih" },
  ],
  classes: [
    { key: "minikler", name: "Minikler (7-9 yaş)", description: "Cumartesi 10:00-12:30", teachers: ["gulsum", "hatice"], weekday: 6, startTime: "10:00", ages: [7, 9] },
    { key: "kasifler", name: "Kâşifler (9-11 yaş)", description: "Cumartesi 13:00-15:30", teachers: ["gulsum", "orhan"], weekday: 6, startTime: "13:00", ages: [9, 11] },
    { key: "yildizlar", name: "Yıldızlar (12-13 yaş)", description: "Pazar 10:00-12:30", teachers: ["orhan", "hatice"], weekday: 0, startTime: "10:00", ages: [12, 13] },
    { key: "gencler", name: "Gençler (14-16 yaş)", description: "Pazar 13:00-15:30", teachers: ["gulsum", "orhan", "hatice"], weekday: 0, startTime: "13:00", ages: [14, 16] },
  ],
  learners: demoLearnerAccounts([
    ["Ali", "Korkmaz", "minikler"], ["Elif", "Sezer", "minikler"], ["Hamza", "Taş", "minikler"], ["Asya", "Özdemir", "minikler"], ["Mustafa", "Işık", "minikler"], ["Duru", "Kaplan", "minikler"],
    ["Yiğit", "Aslan", "kasifler"], ["Zeynep", "Bozkurt", "kasifler"], ["Enes", "Çakır", "kasifler"], ["Melek", "Duman", "kasifler"], ["Tuna", "Ergin", "kasifler"], ["Rabia", "Güler", "kasifler"],
    ["Kuzey", "Sarı", "yildizlar"], ["Sude", "Tunç", "yildizlar"], ["Ahmet", "Uysal", "yildizlar"], ["Esma", "Yıldız", "yildizlar"], ["Can", "Özer", "yildizlar"], ["İkra", "Şen", "yildizlar"],
    ["Batuhan", "Karataş", "gencler"], ["Ceren", "Soylu", "gencler"], ["Umut", "Bayrak", "gencler"], ["Büşra", "Ekinci", "gencler"], ["Onur", "Gündüz", "gencler"], ["Sena", "Turan", "gencler"],
  ], emailDomain),
  courses: [
    {
      key: "turkce",
      title: "Türkçe okuma ve yazma",
      description: "Türk alfabesi, kısa hikâyeler, bir yazma ödevi ve bir bulmacayla Türkçeni geliştir.",
      published: true,
      awardKind: "BADGE",
      catalogListed: false,
      classes: ["minikler", "kasifler", "yildizlar", "gencler"],
      modules: [
        {
          title: "Alfabe ve sesler",
          description: "Türk alfabesinin 29 harfini tanı.",
          lessons: [
            {
              title: "Türk alfabesi",
              type: "TEXT",
              text: "Türk alfabesinde 29 harf vardır. Bunların 8'i ünlü (a, e, ı, i, o, ö, u, ü), 21'i ünsüzdür.\n\nQ, W ve X harfleri Türk alfabesinde yoktur.\n\nHecelerin sayısını bulmak kolaydır: bir kelimede kaç ünlü varsa o kadar hece vardır. \"Kalem\" kelimesinde iki ünlü, yani iki hece bulunur.",
            },
            { title: "TDK Sözlük'te bir kelime ara", type: "LINK", url: "https://sozluk.gov.tr/" },
            {
              title: "Alfabe testi",
              type: "QUIZ",
              teacher: "gulsum",
              quiz: {
                kind: "QUIZ",
                minimumScore: null,
                maxAttempts: null,
                questions: [
                  { prompt: "Türk alfabesinde kaç harf vardır?", options: ["26", "28", "29", "31"], correctIndex: 2 },
                  { type: "MULTIPLE", prompt: "Hangileri ünlü harftir? (Birden fazla seç)", options: ["e", "m", "ı", "ö", "ç"], correctIndexes: [0, 2, 3] },
                  { type: "TRUE_FALSE", prompt: "X harfi Türk alfabesinde vardır.", options: TRUE_FALSE, correctIndex: 1 },
                  { prompt: "\"Öğretmen\" kelimesi kaç hecelidir?", options: ["2", "3", "4"], correctIndex: 1 },
                  { type: "OPEN", prompt: "İçinde \"ş\" harfi olan iki kelime yaz.", modelAnswer: "Örneğin: şeker, güneş, kuş, şemsiye." },
                ],
              },
            },
          ],
        },
        {
          title: "Okuma ve yazma",
          description: "Bir hikâye oku, kendini tanıt ve bulmacayı çöz.",
          lessons: [
            {
              title: "Hikâye: Çınar ağacının altında",
              type: "TEXT",
              text: "Okulun bahçesinde çok yaşlı bir çınar ağacı vardı. Teneffüste Asya ile Hamza ağacın altına oturdular.\n\nHamza yerde küçük bir kuş yuvası buldu. Rüzgâr yuvayı düşürmüştü. İki arkadaş hemen öğretmenlerine haber verdi. Gülsüm Öğretmen bir merdiven getirdi ve yuvayı dikkatle yerine koydu.\n\nErtesi hafta ağaçtan cıvıltılar geliyordu. Asya gülümsedi: \"Bizi unutmamışlar!\"",
            },
            {
              title: "Kendini beş cümleyle tanıt",
              type: "TASK",
              teacher: "gulsum",
              text: "Kendini beş cümleyle tanıt. Adını, yaşını, aileni, en sevdiğin yemeği ve hobini yaz.",
              criteria: ["Beş tam cümle var", "Büyük harfler ve noktalar doğru", "Konunun dışına çıkılmamış"],
              answers: [
                "Benim adım {first}. {age} yaşındayım. Annem, babam ve bir kardeşim var. En sevdiğim yemek mantı. Boş zamanlarımda futbol oynarım.",
                "Adım {first}. {age} yaşındayım ve iki ablam var. En çok mercimek çorbasını severim. Resim yapmaya bayılırım. Büyüyünce mimar olmak istiyorum.",
                "Merhaba, ben {first}. {age} yaşındayım. Ailemle birlikte yaşıyorum. En sevdiğim yemek lahmacun. Hobim bisiklete binmek.",
              ],
            },
            {
              title: "Okul bulmacası",
              type: "QUIZ",
              teacher: "gulsum",
              quiz: {
                kind: "CROSSWORD",
                minimumScore: 50,
                maxAttempts: null,
                questions: [
                  { type: "WORD", prompt: "Derslerimizi yaptığımız oda", word: "sınıf" },
                  { type: "WORD", prompt: "Bize ders anlatan kişi", word: "öğretmen" },
                  { type: "WORD", prompt: "Sayfaları olan ve okuduğumuz şey", word: "kitap" },
                  { type: "WORD", prompt: "Derste içine yazı yazdığımız şey", word: "defter" },
                  { type: "WORD", prompt: "Yazı yazmak için kullandığımız araç", word: "kalem" },
                  { type: "WORD", prompt: "Yanlış yazdığımızı silen araç", word: "silgi" },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "matematik",
      title: "Matematik: kesirler ve yüzdeler",
      description: "Kesirleri ve yüzdeleri günlük hayattan örneklerle öğren, sonunda sınavda kendini göster.",
      published: true,
      awardKind: "BADGE",
      catalogListed: false,
      classes: ["kasifler", "yildizlar", "gencler"],
      modules: [
        {
          title: "Kesirler",
          description: "Kesir nedir ve kesirler nasıl karşılaştırılır?",
          lessons: [
            {
              title: "Kesir nedir?",
              type: "TEXT",
              text: "Kesir, bir bütünün eş parçalarını gösterir. 3/4 kesrinde 4 paydadır: bütün dört eş parçaya bölünmüştür. 3 ise paydır: bu parçalardan üçünü aldık.\n\nPaydaları aynı olan kesirlerde payı büyük olan kesir daha büyüktür. Yani 3/4, 2/4'ten büyüktür.",
            },
            { title: "Kesirler hakkında daha fazla bilgi (Vikipedi)", type: "LINK", url: "https://tr.wikipedia.org/wiki/Kesir" },
            {
              title: "Kesir testi",
              type: "QUIZ",
              teacher: "orhan",
              quiz: {
                kind: "QUIZ",
                minimumScore: 60,
                maxAttempts: null,
                questions: [
                  { prompt: "Hangi kesir en büyüktür?", options: ["1/5", "2/5", "4/5"], correctIndex: 2 },
                  { type: "TRUE_FALSE", prompt: "1/2 ile 2/4 birbirine eşittir.", options: TRUE_FALSE, correctIndex: 0 },
                  { type: "MULTIPLE", prompt: "Hangileri 1/3'e eşittir? (Birden fazla seç)", options: ["2/6", "3/9", "2/3", "4/12"], correctIndexes: [0, 1, 3] },
                  { prompt: "1/4 + 2/4 kaç eder?", options: ["3/8", "3/4", "2/4", "1"], correctIndex: 1 },
                  { prompt: "Bir börek 8 dilime bölündü ve 3 dilimi yendi. Böreğin ne kadarı kaldı?", options: ["3/8", "5/8", "3/5", "8/5"], correctIndex: 1 },
                ],
              },
            },
          ],
        },
        {
          title: "Yüzdeler",
          description: "Alışverişte ve günlük hayatta yüzde hesabı.",
          lessons: [
            {
              title: "Çarşıda yüzde hesabı",
              type: "TEXT",
              text: "Yüzde, yüz eş parçadan kaçını aldığımızı gösterir. %25, yüzde yirmi beş demektir ve dörtte bire eşittir.\n\n40 avroluk bir montta %25 indirim varsa indirim 10 avrodur. Mont için 30 avro ödersin.",
            },
            {
              title: "Yüzde alıştırması",
              type: "QUIZ",
              teacher: "orhan",
              quiz: {
                kind: "QUIZ",
                minimumScore: null,
                maxAttempts: null,
                questions: [
                  { prompt: "60'ın %50'si kaçtır?", options: ["15", "20", "30", "50"], correctIndex: 2 },
                  { prompt: "350'nin %10'u kaçtır?", options: ["3,5", "35", "10", "70"], correctIndex: 1 },
                  { type: "TRUE_FALSE", prompt: "%75 ile 3/4 aynıdır.", options: TRUE_FALSE, correctIndex: 0 },
                  { prompt: "200 avroluk bir bisiklette %20 indirim var. Kaç avro ödersin?", options: ["160", "180", "140", "120"], correctIndex: 0 },
                ],
              },
            },
          ],
        },
        {
          title: "Sınav",
          description: "Kesirler ve yüzdeler sınavı. Üç deneme hakkın var.",
          lessons: [
            {
              title: "Kesirler ve yüzdeler sınavı",
              type: "QUIZ",
              teacher: "orhan",
              quiz: {
                kind: "TEST",
                minimumScore: 60,
                maxAttempts: 3,
                questions: [
                  { prompt: "0,5 hangi kesre eşittir?", options: ["1/5", "1/2", "5/1", "2/5"], correctIndex: 1 },
                  { prompt: "80'in %25'i kaçtır?", options: ["20", "25", "40", "8"], correctIndex: 0 },
                  { type: "TRUE_FALSE", prompt: "2/3, 3/4'ten büyüktür.", options: TRUE_FALSE, correctIndex: 1 },
                  { type: "MULTIPLE", prompt: "Hangileri dörtte bire eşittir? (Birden fazla seç)", options: ["1/4", "%25", "0,4", "0,25"], correctIndexes: [0, 1, 3] },
                  { prompt: "20'nin 3/5'i kaçtır?", options: ["6", "10", "12", "15"], correctIndex: 2 },
                  { type: "OPEN", prompt: "60'ın %15'ini nasıl hesaplarsın? Kendi cümlelerinle anlat.", modelAnswer: "%10'u 6, %5'i 3 eder. İkisini toplarsak %15'i 9 olur." },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "din",
      title: "Dinimizi öğreniyoruz",
      description: "İslam'ın şartları, abdest ve güzel ahlak üzerine temel bilgiler.",
      published: true,
      awardKind: "CERTIFICATE",
      catalogListed: false,
      classes: ["minikler", "yildizlar"],
      modules: [
        {
          title: "Temel bilgiler",
          description: "İslam'ın beş şartı ve abdest.",
          lessons: [
            {
              title: "İslam'ın beş şartı",
              type: "TEXT",
              text: "İslam'ın şartı beştir:\n\n1. Kelime-i şehadet getirmek\n2. Namaz kılmak\n3. Oruç tutmak\n4. Zekât vermek\n5. Hacca gitmek\n\nGünde beş vakit namaz vardır: sabah, öğle, ikindi, akşam ve yatsı.",
            },
            {
              title: "İslam'ın şartları testi",
              type: "QUIZ",
              teacher: "hatice",
              quiz: {
                kind: "QUIZ",
                minimumScore: null,
                maxAttempts: null,
                questions: [
                  { prompt: "İslam'ın şartı kaçtır?", options: ["3", "5", "6"], correctIndex: 1 },
                  { prompt: "Günde kaç vakit namaz vardır?", options: ["3", "4", "5", "7"], correctIndex: 2 },
                  { type: "TRUE_FALSE", prompt: "Oruç, ramazan ayında tutulur.", options: TRUE_FALSE, correctIndex: 0 },
                  { type: "MULTIPLE", prompt: "Hangileri namaz vaktidir? (Birden fazla seç)", options: ["Sabah", "İkindi", "Bayram", "Yatsı"], correctIndexes: [0, 1, 3] },
                ],
              },
            },
          ],
        },
        {
          title: "Güzel ahlak",
          description: "Yardımlaşma, doğruluk ve teşekkür etmek.",
          lessons: [
            {
              title: "Hikâye: Paylaşılan ekmek",
              type: "TEXT",
              text: "Mustafa okula iki dilim ekmek getirmişti. Teneffüste arkadaşı Ali'nin yemeğini evde unuttuğunu fark etti.\n\nMustafa ekmeğinin birini hemen Ali'ye uzattı. Ali çok sevindi ve teşekkür etti. Akşam Mustafa olanları dedesine anlattı. Dedesi gülümsedi: \"Paylaşınca ekmek azalır ama sevgi çoğalır.\"",
            },
            {
              title: "Bir iyilik yap ve anlat",
              type: "TASK",
              teacher: "hatice",
              text: "Bu hafta evde veya okulda bir iyilik yap. Ne yaptığını ve sonunda ne hissettiğini en az üç cümleyle anlat.",
              criteria: ["En az üç cümle var", "Yapılan iyilik açıkça anlatılmış", "Kendi duygunu yazmışsın"],
              answers: [
                "Bu hafta anneme sofrayı kurarken yardım ettim. Tabakları ve bardakları ben taşıdım. Annem bana teşekkür etti ve ben çok mutlu oldum.",
                "Komşumuz Fatma Teyze'nin alışveriş torbalarını taşıdım. Bana dua etti. Kendimi çok iyi hissettim.",
                "Kardeşime ödevinde yardım ettim. Birlikte bütün soruları çözdük. O sevinince ben de sevindim.",
              ],
            },
            {
              title: "Hikâye soruları",
              type: "QUIZ",
              teacher: "hatice",
              quiz: {
                kind: "QUIZ",
                minimumScore: 50,
                maxAttempts: null,
                questions: [
                  { prompt: "Mustafa okula kaç dilim ekmek getirdi?", options: ["1", "2", "3"], correctIndex: 1 },
                  { prompt: "Yemeğini evde kim unuttu?", options: ["Mustafa", "Ali", "Dede"], correctIndex: 1 },
                  { type: "TRUE_FALSE", prompt: "Mustafa ekmeğini paylaşmak istemedi.", options: TRUE_FALSE, correctIndex: 1 },
                  { type: "OPEN", prompt: "Dedenin son cümlesi sence ne anlama geliyor?", modelAnswer: "Paylaşmak insanları birbirine yaklaştırır; elimizdeki azalsa da dostluk ve sevgi büyür." },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "tarih",
      title: "Tarih ve kültürümüz",
      description: "Bayramlarımız, Avrupa'ya göç tarihi ve bir final sınavı.",
      published: true,
      awardKind: "CERTIFICATE",
      catalogListed: true,
      classes: ["yildizlar", "gencler"],
      modules: [
        {
          title: "Bayramlarımız",
          description: "Millî ve dinî bayramlar.",
          lessons: [
            {
              title: "Millî ve dinî bayramlar",
              type: "TEXT",
              text: "Türkiye Büyük Millet Meclisi 23 Nisan 1920'de açıldı. Bu gün, Ulusal Egemenlik ve Çocuk Bayramı olarak kutlanır.\n\n29 Ekim 1923'te Cumhuriyet ilan edildi. Her yıl 29 Ekim'de Cumhuriyet Bayramı kutlanır.\n\nRamazan Bayramı üç gün, Kurban Bayramı dört gün sürer.",
            },
            { title: "Ramazan Bayramı (Vikipedi)", type: "LINK", url: "https://tr.wikipedia.org/wiki/Ramazan_Bayram%C4%B1" },
            {
              title: "Bayram testi",
              type: "QUIZ",
              teacher: "hatice",
              quiz: {
                kind: "QUIZ",
                minimumScore: 60,
                maxAttempts: null,
                questions: [
                  { prompt: "23 Nisan'da hangi bayram kutlanır?", options: ["Cumhuriyet Bayramı", "Ulusal Egemenlik ve Çocuk Bayramı", "Zafer Bayramı"], correctIndex: 1 },
                  { prompt: "Kurban Bayramı kaç gün sürer?", options: ["2", "3", "4", "5"], correctIndex: 2 },
                  { type: "TRUE_FALSE", prompt: "Cumhuriyet 1923 yılında ilan edildi.", options: TRUE_FALSE, correctIndex: 0 },
                  { type: "MULTIPLE", prompt: "Hangileri millî bayramdır? (Birden fazla seç)", options: ["23 Nisan", "Kurban Bayramı", "29 Ekim", "19 Mayıs"], correctIndexes: [0, 2, 3] },
                ],
              },
            },
          ],
        },
        {
          title: "Göç tarihi",
          description: "Türkiye'den Avrupa'ya göçün hikâyesi.",
          lessons: [
            {
              title: "1960'lar: Avrupa'ya yolculuk",
              type: "TEXT",
              text: "Türkiye 1961'de Almanya ile, 1964'te Hollanda, Belçika ve Avusturya ile iş gücü anlaşması imzaladı. Binlerce genç fabrikalarda ve madenlerde çalışmak için yola çıktı.\n\nÇoğu birkaç yıl çalışıp geri dönmeyi düşünüyordu. Zamanla aileleri de geldi ve yeni bir hayat kurdular.",
            },
            {
              title: "Bir büyüğünle röportaj",
              type: "TASK",
              teacher: "hatice",
              text: "Annen, baban, büyükannen veya büyükbabanla ailenizin göç hikâyesi hakkında konuş. Öğrendiklerini en az beş cümleyle yaz.",
              criteria: ["En az beş cümle var", "En az bir yıl veya yer adı geçiyor", "Seni şaşırtan bir şeyi yazmışsın"],
              answers: [
                "Dedem 1969 yılında trenle Rotterdam'a gelmiş. İlk işi tersanedeymiş. En çok ailesini özlemiş. Babaannem dört yıl sonra gelmiş. Dedemin ilk kışı hiç unutamaması beni şaşırttı.",
                "Büyükannem 1974 yılında Belçika'ya, Gent şehrine gelmiş. Dil bilmediği için ilk aylar çok zor geçmiş. Komşusu ona dili öğretmiş. Sonra bir dokuma fabrikasında çalışmış. Komşusuyla hâlâ görüşmesi beni şaşırttı.",
              ],
            },
          ],
        },
        {
          title: "Final sınavı",
          description: "İki deneme hakkın var. Geçme notu %70.",
          lessons: [
            {
              title: "Tarih ve kültür final sınavı",
              type: "QUIZ",
              teacher: "hatice",
              quiz: {
                kind: "EXAM",
                minimumScore: 70,
                maxAttempts: 2,
                questions: [
                  { prompt: "Türkiye ile Hollanda arasındaki iş gücü anlaşması hangi yıl imzalandı?", options: ["1956", "1964", "1971", "1983"], correctIndex: 1 },
                  { type: "TRUE_FALSE", prompt: "Türkiye, Almanya ile anlaşmayı Hollanda'dan önce imzaladı.", options: TRUE_FALSE, correctIndex: 0 },
                  { prompt: "Ramazan Bayramı kaç gün sürer?", options: ["2", "3", "4"], correctIndex: 1 },
                  { type: "MULTIPLE", prompt: "İlk göçmenlerin çoğu nerede çalıştı? (Birden fazla seç)", options: ["Fabrikalarda", "Madenlerde", "Bankalarda", "Üniversitelerde"], correctIndexes: [0, 1] },
                  { prompt: "Cumhuriyet Bayramı hangi gün kutlanır?", options: ["23 Nisan", "19 Mayıs", "29 Ekim"], correctIndex: 2 },
                  { type: "TRUE_FALSE", prompt: "Aileler genellikle ilk işçilerle aynı anda geldi.", options: TRUE_FALSE, correctIndex: 1 },
                  { prompt: "Ramazan ayından sonra hangi bayram gelir?", options: ["Kurban Bayramı", "Ramazan Bayramı", "Zafer Bayramı"], correctIndex: 1 },
                  { type: "OPEN", prompt: "Röportajında seni en çok ne şaşırttı? Nedenini de yaz.", modelAnswer: "Öğrencinin kendi örneği ve açıklaması; örneğin ilk kışın ne kadar soğuk geçtiği." },
                ],
              },
            },
          ],
        },
      ],
    },
    {
      key: "fen",
      title: "Fen bilgisi: suyun yolculuğu (taslak)",
      description: "Hazırlık aşamasında: öğretmen bu kurs üzerinde çalışıyor.",
      published: false,
      awardKind: null,
      catalogListed: false,
      classes: [],
      modules: [
        {
          title: "Su döngüsü",
          description: "Buharlaşma, bulutlar ve yağmur.",
          lessons: [
            { title: "Denizden buluta", type: "TEXT", text: "Güneş denizdeki suyu ısıtır. Su buharlaşır ve yükselir. Yukarıda hava soğuktur; su buharı minik damlalara dönüşür ve bulutları oluşturur." },
            { title: "Buluttan yağmura", type: "TEXT", text: "Buluttaki damlalar ağırlaşınca yağmur veya kar olarak yere düşer. Su, nehirlerle yeniden denize döner." },
          ],
        },
      ],
    },
  ],
  openAnswersByPrompt: {
    "İçinde \"ş\" harfi olan iki kelime yaz.": ["güneş ve kuş", "şeker, şapka", "taş ile beş", "şemsiye ve kaşık"],
    "60'ın %15'ini nasıl hesaplarsın? Kendi cümlelerinle anlat.": ["Önce %10'unu bulurum, 6 eder. Yarısı 3'tür. Toplamı 9.", "60'ı 100'e böler, 15 ile çarparım. Sonuç 9 olur.", "%10 ile %5'i ayrı ayrı bulup toplarım: 6 + 3 = 9."],
    "Dedenin son cümlesi sence ne anlama geliyor?": ["Paylaşırsak arkadaşlığımız büyür.", "Ekmek azalıyor ama herkes mutlu oluyor.", "Yardım etmek insanları birbirine yaklaştırır."],
    "Röportajında seni en çok ne şaşırttı? Nedenini de yaz.": ["Dedemin üç gün trende yolculuk yapması. Bugün uçakla üç saat sürüyor.", "Büyükannemin dili komşusundan öğrenmesi. Hiç kursa gitmemiş.", "İlk kışın çok soğuk geçmesi, çünkü dedem hiç böyle bir soğuk görmemiş."],
  },
  openAnswers: ["Bence bu konuda en önemli şey birlikte çalışmak."],
  taskAnswers: ["Ödevimi yaptım. Konuyu önce okudum. Sonra kendi cümlelerimle yazdım."],
  taskFeedback: {
    approved: ["Aferin, çok güzel olmuş!", "Güzel yazmışsın. Büyük harflere biraz daha dikkat et.", "Çok düzenli ve anlaşılır, tebrikler."],
    rejected: "Biraz kısa olmuş. En az üç tam cümle yaz ve tekrar dene.",
  },
  classBadges: [
    {
      titleNl: "Fatiha suresi ezber", titleTr: null, descriptionNl: "Fatiha suresini ezberden hatasız okur.", descriptionTr: null,
      icon: "BOOK", grade: "BRONZE", validityMonths: null, teacher: "gulsum", classes: ["minikler", "kasifler"], share: 0.8, awardedWeeksAgo: 8,
    },
    {
      titleNl: "Ayetel Kürsi ezber", titleTr: null, descriptionNl: "Ayetel Kürsi'yi ezbere bilir. Her yıl öğretmene yeniden okunur.", descriptionTr: null,
      icon: "STAR", grade: "GOLD", validityMonths: 12, teacher: "hatice", classes: ["yildizlar", "gencler"], share: 0.5, awardedWeeksAgo: 5,
    },
    {
      titleNl: "Yemek duası", titleTr: null, descriptionNl: "Yemekten önce ve sonra okunan duayı bilir.", descriptionTr: null,
      icon: "HANDS", grade: "BRONZE", validityMonths: 12, teacher: "gulsum", classes: ["minikler"], share: 1, awardedWeeksAgo: 3,
    },
    {
      titleNl: "Namaz duaları", titleTr: null, descriptionNl: "Sübhaneke, Ettehiyyatü ve Salli-Barik dualarını bilir. Üç ayda bir kontrol edilir.", descriptionTr: null,
      icon: "MOON", grade: "SILVER", validityMonths: 3, teacher: "orhan", classes: ["kasifler", "yildizlar"], share: 0.6, awardedWeeksAgo: 11,
    },
    {
      titleNl: "İhlas ve Felak sureleri", titleTr: null, descriptionNl: "İki kısa sureyi ezbere bilir. İki ayda bir tekrar edilir.", descriptionTr: null,
      icon: "LAMP", grade: "SILVER", validityMonths: 2, teacher: "gulsum", classes: ["minikler", "kasifler"], share: 0.5, awardedWeeksAgo: 10, renewedEvery: 2,
    },
    {
      titleNl: "Sınıfın yardımseveri", titleTr: null, descriptionNl: "Sınıf arkadaşlarına ve öğretmenine yardım eder.", descriptionTr: null,
      icon: "HEART", grade: "BRONZE", validityMonths: null, teacher: "hatice", classes: ["minikler", "yildizlar", "gencler"], share: 0.3, awardedWeeksAgo: 2,
      notes: ["Okul şenliğinden sonra sınıfın toplanmasına yardım etti", "Arkadaşına alıştırmayı sabırla anlattı", "Her hafta sandalyeleri düzeltti"],
    },
  ],
  classbookLessons: [
    { topic: "Tanışma ve sınıf kuralları", summary: "Birbirimizi tanıdık, sınıf kurallarını birlikte belirledik ve yılın programını konuştuk.", homework: "Evde ailenle sınıf kurallarını konuş." },
    { topic: "Elif-Ba: eliften dala", summary: "Elif, be, te, se, cim, ha, hı ve dal harflerini önce tek tek, sonra kısa kelimelerde çalıştık.", homework: "Her harfi defterine beş kez yaz." },
    { topic: "Fatiha suresi", summary: "Sureyi birlikte okuduk ve ayetlerin anlamını konuştuk.\nHerkes bir ayeti tek başına okudu.", homework: "Fatiha suresini dördüncü ayete kadar ezberle." },
    { topic: "Abdest", summary: "Abdestin adımlarını gösterdik ve küçük gruplarda uyguladık.", homework: null },
    { topic: "İhlas suresi", summary: "Doğru telaffuza dikkat ederek okuduk ve surenin anlamını konuştuk.", homework: "İhlas suresini her gün üç kez tekrar et." },
    { topic: "Nuh Peygamber'in hikâyesi", summary: "Geminin hikâyesini dinledik, sabrın ne demek olduğunu konuştuk ve resim yaptık.", homework: "Hikâyeyi evde anlat ve resmini tamamla." },
    { topic: "Namazın hareketleri", summary: "Kıyam, rükû, secde ve oturuşu sırayla uyguladık.", homework: "Evde ailenle bir rekât çalış." },
    { topic: "Felak suresi", summary: "Yeni sureye başladık. Önce dinledik, sonra hep birlikte tekrar ettik.", homework: "Felak suresinin ilk üç ayetini ezberle." },
    { topic: "Selamlaşma ve teşekkür", summary: "Selam verme, teşekkür etme ve özür dileme üzerine canlandırma yaptık.", homework: null },
    { topic: "Tekrar ve kısa sözlü sınav", summary: "Bu dönemin surelerini tekrar ettik ve kısa bir sözlü sınav yaptık.", homework: "Zorlandığın sureyi tekrar et." },
    { topic: "Nas suresi", summary: "Sureyi birlikte okuduk ve anlamını konuştuk.", homework: "Nas suresinin tamamını ezberle." },
    { topic: "Ramazana hazırlık", summary: "", homework: null },
  ],
  texts: {
    learnerTitle: "Öğrenci",
    lateNote: "10 dakika geç geldi",
    excusedNote: "Velisi hasta olduğunu bildirdi",
    feedback: {
      author: "gulsum",
      language: "tr",
      title: "Test doğru cevabı yanlış sayıyor",
      description: "Dersten sonraki testte öğrenci doğru cevabı seçiyor ama testte \"Yanlış\" yazıyor.",
      stepsToReproduce: "1. Dersteki testi aç.\n2. Birinci ve ikinci soruyu cevapla.\n3. Üçüncü soruda doğru cevabı seç.",
      expected: "Cevabın doğru sayılması.",
      actual: "Testte \"Yanlış\" yazıyor ve öğrenci puan alamıyor.",
      comment: "Kâşifler sınıfında iki öğrencide de aynı şey oldu.",
    },
  },
};
