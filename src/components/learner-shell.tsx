import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { LanguagePicker } from "@/components/interface-language";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";

export async function LearnerShell({ children, home = false, catalog = false, profile = false, leaderboard = false, organizations = false }: {
  children: ReactNode;
  home?: boolean;
  catalog?: boolean;
  profile?: boolean;
  leaderboard?: boolean;
  organizations?: boolean;
}) {
  const t = interfaceText(await readInterfaceLanguage());
  return (
    <div className="learner-shell">
      <a className="skip-link" href="#learner-main">{t("Naar hoofdinhoud", "Ana içeriğe git")}</a>
      <header className="learner-header">
        <div className="learner-header-inner">
          <nav className="learner-navigation" aria-label={t("Leeromgeving", "Öğrenme alanı")}>
            <Link className="admin-brand learner-home-link" href="/learn"
              aria-current={home ? "page" : undefined} aria-label={t("LMS Platform — Mijn cursussen", "LMS Platform — Kurslarım")}>
              <span className="admin-brand-mark" aria-hidden="true">L</span>
              <span>{t("Mijn cursussen", "Kurslarım")}</span>
            </Link>
            <Link className="learner-text-link" href="/learn/catalog" aria-current={catalog ? "page" : undefined}>
              {t("Catalogus", "Katalog")}
            </Link>
            <Link className="learner-text-link" href="/learn/profile" prefetch={false} aria-current={profile ? "page" : undefined}>
              {t("Profiel", "Profil")}
            </Link>
            <Link className="learner-text-link" href="/learn/leaderboard" prefetch={false} aria-current={leaderboard ? "page" : undefined}>
              {t("Scorebord", "Liderlik tablosu")}
            </Link>
            <a className="learner-text-link" href="/organizations" aria-current={organizations ? "page" : undefined}>{t("Organisaties", "Kuruluşlar")}</a>
          </nav>
          <div className="learner-header-actions">
            <LogoutButton />
            <LanguagePicker />
          </div>
        </div>
      </header>
      <main id="learner-main" className="learner-main" tabIndex={-1}>{children}</main>
    </div>
  );
}
