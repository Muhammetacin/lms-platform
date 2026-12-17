"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useInterfaceLanguage } from "@/components/interface-language-context";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import { interfaceText } from "@/lib/interface-language";
import { learnerSection, type LearnerSection as Section } from "@/lib/learner-navigation";

/** LMS-165 (#194): `showClassbook` adds Klasboek when the school has the module. */
export function LearnerNavigation({ showClassbook = false }: { showClassbook?: boolean } = {}) {
  const t = interfaceText(useInterfaceLanguage());
  const active = learnerSection(usePathname() ?? "");
  const links: Array<{ section: Section; href: string; icon: UiIconName; label: string; prefetch?: false }> = [
    { section: "home", href: "/learn", icon: "courses", label: t("Mijn cursussen", "Kurslarım") },
    { section: "catalog", href: "/learn/catalog", icon: "book", label: t("Catalogus", "Katalog") },
    { section: "profile", href: "/learn/profile", icon: "person", label: t("Profiel", "Profil"), prefetch: false },
    { section: "leaderboard", href: "/learn/leaderboard", icon: "trophy", label: t("Scorebord", "Liderlik tablosu"), prefetch: false },
    ...(showClassbook ? [{ section: "classbook" as const, href: "/learn/klasboek", icon: "pen" as const, label: t("Klasboek", "Sınıf defteri"), prefetch: false as const }] : []),
  ];
  return (
    <nav className="learner-navigation" aria-label={t("Leeromgeving", "Öğrenme alanı")}>
      {links.map((link) => (
        <Link key={link.section} className="learner-nav-link" href={link.href} prefetch={link.prefetch}
          aria-current={active === link.section ? "page" : undefined}>
          <UiIcon name={link.icon} />{link.label}
        </Link>
      ))}
    </nav>
  );
}
