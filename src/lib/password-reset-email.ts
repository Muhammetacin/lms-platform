import type { TransactionalEmail } from "./email-delivery-core.ts";

/** LMS-152 (#162): the reset mail, in Turkish (the default language) and Dutch. The link is the only variable. */
export const PASSWORD_RESET_EMAIL_SUBJECT = "Kademe için yeni parola / Nieuw wachtwoord voor Kademe";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function createPasswordResetEmail(recipientEmail: string, resetUrl: string): TransactionalEmail {
  const url = escapeHtml(resetUrl);
  const text = [
    "Kademe için yeni bir parola istedin.",
    "Yeni parolanı bu bağlantıyla belirle:",
    resetUrl,
    "",
    "Bağlantı bir kez çalışır ve 1 saat geçerlidir. Bunu sen istemediysen bu e-postayı yok sayabilirsin; parolan aynı kalır.",
    "",
    "Je hebt gevraagd om een nieuw wachtwoord voor Kademe. Kies een nieuw wachtwoord met de link hierboven. De link werkt één keer en is 1 uur geldig. Heb je dit niet gevraagd? Dan mag je deze mail negeren; je wachtwoord blijft hetzelfde.",
    "",
    "Kademe",
  ].join("\n");
  const html = `<!doctype html>
<html lang="tr">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${PASSWORD_RESET_EMAIL_SUBJECT}</title></head>
  <body style="margin:0;background:#f3f6f3;color:#17231e;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:36px 12px;"><tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#205b3d;padding:22px 32px;color:#fff;font-size:18px;font-weight:700;">Kademe</td></tr>
        <tr><td style="padding:32px;">
          <h1 style="margin:0 0 16px;font-size:24px;">Yeni parola belirle</h1>
          <p style="margin:0 0 24px;font-size:16px;line-height:1.6;">Kademe için yeni bir parola istedin.</p>
          <p style="margin:0 0 24px;"><a href="${url}" style="display:inline-block;border-radius:7px;background:#317653;padding:13px 20px;color:#fff;font-size:15px;font-weight:700;text-decoration:none;">Yeni parola belirle</a></p>
          <p style="margin:0 0 20px;color:#4b5563;font-size:14px;line-height:1.6;">Bağlantı bir kez çalışır ve <strong>1 saat</strong> geçerlidir. Bunu sen istemediysen bu e-postayı yok sayabilirsin.</p>
          <hr style="margin:24px 0;border:0;border-top:1px solid #e5eae5;">
          <p lang="nl" style="margin:0 0 20px;color:#4b5563;font-size:14px;line-height:1.6;">Je hebt gevraagd om een nieuw wachtwoord voor Kademe. <a href="${url}" style="color:#205b3d;">Nieuw wachtwoord kiezen</a>. De link werkt één keer en is 1 uur geldig. Heb je dit niet gevraagd? Dan mag je deze mail negeren.</p>
          <p style="margin:0;color:#667085;font-size:12px;line-height:1.6;">Düğme çalışmıyorsa bu bağlantıyı kopyala: / <span lang="nl">Werkt de knop niet? Kopieer deze link:</span><br><a href="${url}" style="color:#205b3d;word-break:break-all;">${url}</a></p>
        </td></tr>
      </table>
    </td></tr></table>
  </body>
</html>`;
  return { to: recipientEmail, subject: PASSWORD_RESET_EMAIL_SUBJECT, html, text };
}
