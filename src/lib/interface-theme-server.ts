import "server-only";
import { cookies } from "next/headers";
import { interfaceModeCookie, interfaceThemeCookie, parseInterfaceAppearance } from "./interface-theme";

export async function readInterfaceAppearance() {
  const store = await cookies();
  return parseInterfaceAppearance(store.get(interfaceThemeCookie)?.value, store.get(interfaceModeCookie)?.value);
}
