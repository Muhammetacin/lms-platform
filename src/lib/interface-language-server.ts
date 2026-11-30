import "server-only";
import { cookies } from "next/headers";
import { interfaceLanguageCookie, parseInterfaceLanguage } from "./interface-language";

export async function readInterfaceLanguage() {
  return parseInterfaceLanguage((await cookies()).get(interfaceLanguageCookie)?.value);
}
