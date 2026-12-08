import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { LanguagePicker } from "@/components/interface-language";
import { AppearanceControls } from "@/components/interface-theme";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { readInterfaceAppearance } from "@/lib/interface-theme-server";
import { RELEASE_VERSION } from "@/lib/release-version";
import "@/app/learn/learner-themes.css";
import { KademeMark } from "@/components/brand-logo";

export async function LearnerShell({ children, home = false, catalog = false, profile = false, leaderboard = false }: {
  children: ReactNode;
  home?: boolean;
  catalog?: boolean;
  profile?: boolean;
  leaderboard?: boolean;
}) {
  const [language, appearance] = await Promise.all([readInterfaceLanguage(), readInterfaceAppearance()]);
  const t = interfaceText(language);
  return (
    <div className="learner-shell" data-theme={appearance.theme} data-theme-mode={appearance.mode}>
      <a className="skip-link" href="#learner-main">{t("Naar hoofdinhoud", "Ana içeriğe git")}</a>
      <header className="learner-header">
        <div className="learner-header-inner">
          <nav className="learner-navigation" aria-label={t("Leeromgeving", "Öğrenme alanı")}>
            <Link className="admin-brand learner-home-link" href="/learn"
              aria-current={home ? "page" : undefined} aria-label={t("Kademe — Mijn cursussen", "Kademe — Kurslarım")}>
              <span className="admin-brand-mark" aria-hidden="true"><KademeMark /></span>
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
          </nav>
          <div className="learner-header-actions">
            <div className="portal-version-group">
              <AppearanceControls theme={appearance.theme} mode={appearance.mode} />
              <LanguagePicker />
              <small className="portal-version-label">{RELEASE_VERSION}</small>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main id="learner-main" className="learner-main" tabIndex={-1}>{children}</main>
    </div>
  );
}
