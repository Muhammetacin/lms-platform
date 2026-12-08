import "server-only";
import { cookies } from "next/headers";
import { interfaceThemeCookie, parseInterfaceTheme } from "./interface-theme";

export async function readInterfaceTheme() {
  return parseInterfaceTheme((await cookies()).get(interfaceThemeCookie)?.value);
}
