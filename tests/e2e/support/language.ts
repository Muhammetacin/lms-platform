import { interfaceLanguageCookie } from "../../../src/lib/interface-language.ts";

/** The app opens in Turkish by default; the browser suites look for Dutch labels, so they start with Dutch chosen. */
export function dutchStorageState(baseURL: string) {
  return {
    cookies: [{
      name: interfaceLanguageCookie, value: "nl", domain: new URL(baseURL).hostname, path: "/",
      expires: -1, httpOnly: false, secure: false, sameSite: "Lax" as const,
    }],
    origins: [],
  };
}

/** For `clearCookies`: drops the session but keeps the chosen language. */
export const allButLanguage = { name: new RegExp(`^(?!${interfaceLanguageCookie}$)`) };
