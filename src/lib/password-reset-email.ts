import type { TransactionalEmail } from "./email-delivery-core.ts";
import type { InterfaceLanguage } from "./interface-language.ts";

const copies = {
  nl: {
    subject: "Nieuw wachtwoord voor Kademe",
    intro: "Je hebt gevraagd om een nieuw wachtwoord voor Kademe.",
    action: "Kies een nieuw wachtwoord met deze link:",
    button: "Nieuw wachtwoord kiezen",
    validity: "De link werkt één keer en is 1 uur geldig. Heb je dit niet gevraagd? Dan mag je deze mail negeren; je wachtwoord blijft hetzelfde.",
    fallback: "Werkt de knop niet? Kopieer deze link:",
  },
  tr: {
    subject: "Kademe için yeni parola",
    intro: "Kademe için yeni bir parola istedin.",
    action: "Yeni parolanı bu bağlantıyla belirle:",
    button: "Yeni parola belirle",
    validity: "Bağlantı bir kez çalışır ve 1 saat geçerlidir. Bunu sen istemediysen bu e-postayı yok sayabilirsin; parolan aynı kalır.",
    fallback: "Düğme çalışmıyorsa bu bağlantıyı kopyala:",
  },
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

/** LMS-152 (#162): the reset mail, in the given languages and in that order. The link is the only variable. */
export function createPasswordResetEmail(recipientEmail: string, resetUrl: string, languages: InterfaceLanguage[]): TransactionalEmail {
  const url = escapeHtml(resetUrl);
  const parts = languages.map((lang) => ({ lang, ...copies[lang] }));
  const subject = parts.map((copy) => copy.subject).join(" / ");
  const text = [
    ...parts.flatMap((copy, index) => [
      ...(index ? ["", "----------", ""] : []),
      copy.intro, copy.action, resetUrl, "", copy.validity,
    ]),
    "", "Kademe",
  ].join("\n");
  const divider = '\n          <hr style="margin:24px 0;border:0;border-top:1px solid #e5eae5;">';
  const blocks = parts.map((copy) => `
          <div lang="${copy.lang}">
            <h1 style="margin:0 0 16px;font-size:24px;">${copy.button}</h1>
            <p style="margin:0 0 24px;font-size:16px;line-height:1.6;">${copy.intro}</p>
            <p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;border-radius:7px;background:#317653;padding:13px 20px;color:#fff;font-size:15px;font-weight:700;text-decoration:none;">${copy.button}</a></p>
            <p style="margin:0;color:#4b5563;font-size:14px;line-height:1.6;">${copy.validity}</p>
          </div>`).join(divider);
  const html = `<!doctype html>
<html lang="${languages[0]}">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
  <body style="margin:0;background:#f3f6f3;color:#17231e;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:36px 12px;"><tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#205b3d;padding:22px 32px;color:#fff;font-size:18px;font-weight:700;">Kademe</td></tr>
        <tr><td style="padding:32px;">${blocks}${divider}
          <p style="margin:0;color:#667085;font-size:12px;line-height:1.6;">${parts.map((copy) => `<span lang="${copy.lang}">${copy.fallback}</span>`).join(" / ")}<br><a href="${url}" style="color:#205b3d;word-break:break-all;">${url}</a></p>
        </td></tr>
      </table>
    </td></tr></table>
  </body>
</html>`;
  return { to: recipientEmail, subject, html, text };
}
