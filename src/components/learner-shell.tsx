import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";

export function LearnerShell({ children, home = false, catalog = false, profile = false, leaderboard = false }: {
  children: ReactNode;
  home?: boolean;
  catalog?: boolean;
  profile?: boolean;
  leaderboard?: boolean;
}) {
  return (
    <div className="learner-shell" lang="nl">
      <a className="skip-link" href="#learner-main">Naar hoofdinhoud</a>
      <header className="learner-header">
        <div className="learner-header-inner">
          <nav className="learner-navigation" aria-label="Leeromgeving">
            <Link className="admin-brand learner-home-link" href="/learn"
              aria-current={home ? "page" : undefined} aria-label="LMS Platform — Mijn cursussen">
              <span className="admin-brand-mark" aria-hidden="true">L</span>
              <span>Mijn cursussen</span>
            </Link>
            <Link className="learner-text-link" href="/learn/catalog" aria-current={catalog ? "page" : undefined}>
              Catalogus
            </Link>
            <Link className="learner-text-link" href="/learn/profile" prefetch={false} aria-current={profile ? "page" : undefined}>
              Profiel
            </Link>
            <Link className="learner-text-link" href="/learn/leaderboard" prefetch={false} aria-current={leaderboard ? "page" : undefined}>
              Scorebord
            </Link>
          </nav>
          <LogoutButton language="nl" />
        </div>
      </header>
      <main id="learner-main" className="learner-main" tabIndex={-1}>{children}</main>
    </div>
  );
}
