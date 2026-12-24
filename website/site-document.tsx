import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { interfaceLocale, interfaceText, type InterfaceLanguage } from "@/lib/interface-language";
import { defaultLanguage, languagePaths, pageTitle } from "./language";
import { websiteUrl } from "./settings";
import "./app.generated.css";
import "./website.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });

export function siteMetadata(language: InterfaceLanguage): Metadata {
  const title = pageTitle(language);
  const description = interfaceText(language)("Les, aanwezigheid en vooruitgang van uw weekendschool op één plek, in het Nederlands en het Turks.", "Hafta sonu okulunuzun dersleri, yoklaması ve ilerlemesi tek yerde, Hollandaca ve Türkçe.");
  return {
    title,
    description,
    ...(websiteUrl ? {
      metadataBase: new URL(websiteUrl),
      alternates: { canonical: languagePaths[language], languages: { ...languagePaths, "x-default": languagePaths[defaultLanguage] } },
      openGraph: { title, description, url: languagePaths[language], siteName: "Kademe", type: "website" },
    } : { robots: { index: false, follow: false } }),
  };
}

/** Elke taal heeft een eigen adres en een eigen <html lang>, zodat zoekmachines en schermlezers de taal kennen. */
export function SiteDocument({ language, children }: { language: InterfaceLanguage; children: ReactNode }) {
  return (
    <html lang={interfaceLocale(language)} className={inter.variable} data-scroll-behavior="smooth">
      <body className="k">{children}</body>
    </html>
  );
}
