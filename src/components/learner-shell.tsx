import Link from "next/link";
import type { ReactNode } from "react";
import { MobileMenuSettings, UserMenu } from "@/components/user-menu";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { KademeMark } from "@/components/brand-logo";
import { MobileMenuButton } from "@/components/mobile-menu";
import { LearnerNavigation } from "@/components/learner-navigation";
import { RELEASE_VERSION } from "@/lib/release-version";
import { isClassbookEnabled } from "@/lib/classbook-server";
import { getTenantContext } from "@/lib/tenant-context";

async function classbookVisible() {
  try {
    const tenant = await getTenantContext();
    return tenant?.role === "MEMBER" ? await isClassbookEnabled(tenant.organizationId) : false;
  } catch {
    return false;
  }
}

/** The active menu item follows the URL (LearnerNavigation); `home` only marks the logo link on /learn. */
export async function LearnerShell({ children, home = false }: {
  children: ReactNode;
  home?: boolean;
  catalog?: boolean;
  profile?: boolean;
  leaderboard?: boolean;
}) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  const [user, showClassbook] = await Promise.all([getAuthenticatedUser().catch(() => null), classbookVisible()]);
  const userName = user?.name?.trim() || user?.email;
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
          <div className="learner-menu" id="learner-menu">
            <LearnerNavigation showClassbook={showClassbook} />
            <MobileMenuSettings name={userName} detail={t("Leerling", "Öğrenci")} />
            <small className="portal-version-label learner-version">{RELEASE_VERSION}</small>
          </div>
          <UserMenu name={userName} detail={t("Leerling", "Öğrenci")} />
          <MobileMenuButton controls="learner-menu" />
        </div>
      </header>
      <main id="learner-main" className="learner-main" tabIndex={-1}>{children}</main>
    </div>
  );
}
