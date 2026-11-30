"use client";

import { createContext, useContext } from "react";
import type { InterfaceLanguage } from "../lib/interface-language.ts";

export const InterfaceLanguageContext = createContext<InterfaceLanguage>("nl");

export function useInterfaceLanguage() {
  return useContext(InterfaceLanguageContext);
}
