"use client";

import { createContext, useContext } from "react";
import type { InterfaceLanguage } from "../lib/interface-language.ts";
import type { InterfaceAppearance } from "../lib/interface-theme.ts";

export const InterfaceLanguageContext = createContext<InterfaceLanguage>("nl");

export function useInterfaceLanguage() {
  return useContext(InterfaceLanguageContext);
}

export const InterfaceAppearanceContext = createContext<InterfaceAppearance>({ theme: "gece", mode: "light" });

export function useInterfaceAppearance() {
  return useContext(InterfaceAppearanceContext);
}
