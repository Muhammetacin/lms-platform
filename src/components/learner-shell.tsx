import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { LanguagePicker } from "@/components/interface-language";
import { AppearanceControls } from "@/components/interface-theme";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { KademeMark } from "@/components/brand-logo";
import { MobileMenuButton } from "@/components/mobile-menu";
import { UiIcon } from "@/components/ui-icon";
import { RELEASE_VERSION } from "@/lib/release-version";

export async function LearnerShell({ children, home = false, catalog = false, profile = false, leaderboard = false }: {
  children: ReactNode;
  home?: boolean;
  catalog?: boolean;
  profile?: boolean;
  leaderboard?: boolean;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return (
    <div className="learner-shell">
      <a className="skip-link" href="#learner-main">{t("Naar hoofdinhoud", "Ana içeriğe git")}</a>
      <header className="learner-header">
        <div className="learner-header-inner">
          <Link className="admin-brand learner-home-link" href="/learn"
            aria-current={home ? "page" : undefined} aria-label={t("Kademe — Mijn cursussen", "Kademe — Kurslarım")}>
            <span className="admin-brand-mark" aria-hidden="true"><KademeMark /></span>
            <span>Kademe</span>
          </Link>
          <MobileMenuButton controls="learner-menu" />
          <div className="learner-menu" id="learner-menu">
            <nav className="learner-navigation" aria-label={t("Leeromgeving", "Öğrenme alanı")}>
              <Link className="learner-nav-link" href="/learn" aria-current={home ? "page" : undefined}>
                <UiIcon name="courses" />{t("Mijn cursussen", "Kurslarım")}
              </Link>
              <Link className="learner-nav-link" href="/learn/catalog" aria-current={catalog ? "page" : undefined}>
                <UiIcon name="book" />{t("Catalogus", "Katalog")}
              </Link>
              <Link className="learner-nav-link" href="/learn/profile" prefetch={false} aria-current={profile ? "page" : undefined}>
                <UiIcon name="person" />{t("Profiel", "Profil")}
              </Link>
              <Link className="learner-nav-link" href="/learn/leaderboard" prefetch={false} aria-current={leaderboard ? "page" : undefined}>
                <UiIcon name="trophy" />{t("Scorebord", "Liderlik tablosu")}
              </Link>
            </nav>
            <div className="learner-header-actions">
              <div className="portal-version-group">
                <AppearanceControls />
                <LanguagePicker />
                <small className="portal-version-label">{RELEASE_VERSION}</small>
              </div>
              <LogoutButton />
            </div>
          </div>
        </div>
      </header>
      <main id="learner-main" className="learner-main" tabIndex={-1}>{children}</main>
    </div>
  );
}
