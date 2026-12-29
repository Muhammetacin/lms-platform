import { interfaceText, type InterfaceLanguage } from "./interface-language.ts";

export function loginErrorMessage(code: unknown, language: InterfaceLanguage = "nl"): string {
  const t = interfaceText(language);
  if (code === "invalid_credentials") return t("E-mailadres of wachtwoord is onjuist.", "E-posta adresi veya parola yanlış.");
  if (code === "invalid_code") return t("Die code klopt niet of is al gebruikt. Wacht op de volgende code.", "Kod yanlış veya daha önce kullanıldı. Bir sonraki kodu bekle.");
  if (code === "login_rate_limited") return t("Te veel aanmeldpogingen. Probeer het over enkele minuten opnieuw.", "Çok fazla giriş denemesi. Birkaç dakika sonra tekrar deneyin.");
  if (code === "authentication_unavailable") return t("Aanmelden is tijdelijk niet beschikbaar.", "Şu anda oturum açılamıyor.");
  return t("Aanmelden is mislukt. Probeer het opnieuw.", "Oturum açılamadı. Lütfen tekrar deneyin.");
}

export function createLoginRequest(email: string, password: string, code?: string, rememberDevice = false): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify({ email, password, ...(code ? { code, rememberDevice } : {}) }),
  };
}

export function createLogoutRequest(): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: "{}",
  };
}
