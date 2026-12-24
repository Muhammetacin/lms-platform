import type { TransactionalEmail } from "./email-delivery-core.ts";
import type { InterfaceLanguage } from "./interface-language.ts";

/** Who the invitation is for. Parents read this mail for their child, so it names the school and the learner. */
export type InvitationEmailDetails = { schoolName: string; learnerName: string | null };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

/** Names come from the school: one line, no control characters, so they cannot add lines to the subject or text. */
function oneLine(value: string | null, max = 120): string {
  const clean = (value ?? "").replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/**
 * LMS-185 (#264): the invitation, in the given languages and in that order. The subject names the school but never the learner,
 * because a subject is readable on a locked phone.
 */
export function createEmployeeInvitationEmail(
  recipientEmail: string,
  activationUrl: string,
  details: InvitationEmailDetails,
  languages: InterfaceLanguage[],
): TransactionalEmail {
  const school = oneLine(details.schoolName) || "Kademe";
  const learner = oneLine(details.learnerName);

  const nl = {
    subject: "Kademe-account activeren",
    title: "Account activeren",
    button: "Wachtwoord kiezen",
    fallback: "Werkt de knop niet? Kopieer deze link:",
    intro: learner
      ? `${school} heeft op Kademe een account gemaakt voor ${learner}. Kademe is het online leerplatform van de school.`
      : `${school} heeft op Kademe een account voor je gemaakt. Kademe is het online leerplatform van de school.`,
    parent: "Ben je de ouder? Doe deze stappen dan samen met je kind.",
    steps: [
      "Open de link en kies een wachtwoord.",
      "Meld je daarna aan met dit e-mailadres en het nieuwe wachtwoord.",
      "Bewaar het wachtwoord op een veilige plek.",
    ],
    validity: "De link werkt één keer en is 72 uur geldig. Is hij verlopen? Vraag de school om een nieuwe.",
    ignore: "Verwachtte je deze mail niet? Dan mag je hem negeren.",
  };
  const tr: typeof nl = {
    subject: "Kademe hesabını etkinleştirme",
    title: "Hesabı etkinleştirin",
    button: "Parola belirleyin",
    fallback: "Düğme çalışmıyorsa bu bağlantıyı kopyalayın:",
    intro: learner
      ? `${school}, ${learner} için Kademe'de bir hesap açtı. Kademe, okulun çevrim içi öğrenme platformudur.`
      : `${school}, sizin için Kademe'de bir hesap açtı. Kademe, okulun çevrim içi öğrenme platformudur.`,
    parent: "Veliyseniz bu adımları çocuğunuzla birlikte yapın.",
    steps: [
      "Bağlantıyı açın ve bir parola belirleyin.",
      "Ardından bu e-posta adresi ve yeni parolayla giriş yapın.",
      "Parolayı güvenli bir yerde saklayın.",
    ],
    validity: "Bağlantı bir kez çalışır ve 72 saat geçerlidir. Süresi dolduysa okuldan yeni bir bağlantı isteyin.",
    ignore: "Bu e-postayı beklemiyorsanız yok sayabilirsiniz.",
  };

  const copies = languages.map((lang) => ({ lang, ...{ nl, tr }[lang] }));
  const subject = `${school}: ${copies.map((copy) => copy.subject).join(" / ")}`;
  const numbered = (steps: string[]) => steps.map((step, index) => `${index + 1}. ${step}`);
  const text = [
    ...copies.flatMap((copy, index) => [
      ...(index ? ["", "----------", ""] : []),
      copy.intro, copy.parent, "", ...numbered(copy.steps), "", activationUrl, "", copy.validity, copy.ignore,
    ]),
    "", "Kademe",
  ].join("\n");

  const url = escapeHtml(activationUrl);
  const divider = '\n          <hr style="margin:28px 0;border:0;border-top:1px solid #e5eae5;">';
  const block = (copy: (typeof copies)[number]) => `
          <div lang="${copy.lang}">
            <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;">${copy.title}</h1>
            <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">${escapeHtml(copy.intro)}</p>
            <p style="margin:0 0 12px;font-size:16px;line-height:1.6;">${copy.parent}</p>
            <ol style="margin:0 0 24px;padding-left:22px;font-size:16px;line-height:1.7;">${copy.steps.map((step) => `<li>${step}</li>`).join("")}</ol>
            <p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;border-radius:7px;background:#317653;padding:13px 20px;color:#fff;font-size:15px;font-weight:700;text-decoration:none;">${copy.button}</a></p>
            <p style="margin:0;color:#4b5563;font-size:14px;line-height:1.6;">${copy.validity} ${copy.ignore}</p>
          </div>`;
  const html = `<!doctype html>
<html lang="${languages[0]}">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
  <body style="margin:0;background:#f3f6f3;color:#17231e;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:36px 12px;"><tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#205b3d;padding:22px 32px;color:#fff;font-size:18px;font-weight:700;">Kademe</td></tr>
        <tr><td style="padding:32px;">${copies.map(block).join(divider)}${divider}
          <p style="margin:0;color:#667085;font-size:12px;line-height:1.6;">${copies.map((copy) => `<span lang="${copy.lang}">${copy.fallback}</span>`).join(" / ")}<br><a href="${url}" style="color:#205b3d;word-break:break-all;">${url}</a></p>
        </td></tr>
      </table>
    </td></tr></table>
  </body>
</html>`;
  return { to: recipientEmail, subject, html, text };
}
