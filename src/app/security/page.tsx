import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AdminWorkspace } from "@/components/admin-workspace";
import { AuthHeading, AuthLayout } from "@/components/auth-layout";
import { LanguagePicker } from "@/components/interface-language";
import { KCrumbs, KPageHeader } from "@/components/kademe-ui";
import { LogoutButton } from "@/components/logout-button";
import { TwoFactorSettings } from "@/components/two-factor-settings";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { isAdminRole } from "@/lib/admin-portal-core";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { hasAcceptedPrivacy, privacyConsentPath } from "@/lib/privacy-consent-core";
import { getTwoFactorStore, twoFactorSetupRequired } from "@/lib/two-factor-server";
import "../admin/dashboard.css";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Tweestapslogin | Kademe", "İki adımlı giriş | Kademe") };
}

/** v2.0.38: de directeur of schoolbeheerder stelt de verplichte tweede stap in, of wisselt later van telefoon. */
export default async function SecurityPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  if (!hasAcceptedPrivacy(user.privacyAcceptedVersion)) redirect(privacyConsentPath);
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  let required: boolean;
  let status: { enabledAt: Date | null; recoveryCodesLeft: number };
  try {
    [required, status] = await Promise.all([twoFactorSetupRequired(user.id), getTwoFactorStore().then((store) => store.status(user.id))]);
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/security" });
    return <AdminDataUnavailableView language={language} />;
  }

  if (required) {
    return (
      <AuthLayout language={language} languageControl={<LanguagePicker />} labelledBy="security-page-title" wide>
        <AuthHeading id="security-page-title" title={t("Beveilig je account", "Hesabını koru")}
          lead={t("Jij kunt bij de gegevens van alle leerlingen van je school. Daarom vraagt Kademe bij het aanmelden ook een code van je telefoon. Stel dat eerst in; daarna kun je verder.",
            "Okulundaki tüm öğrencilerin bilgilerine erişebiliyorsun. Bu yüzden Kademe girişte telefonundaki kodu da ister. Önce bunu ayarla; sonra devam edebilirsin.")} />
        <TwoFactorSettings enabledOn={null} recoveryCodesLeft={0} doneHref="/" />
        <LogoutButton />
      </AuthLayout>
    );
  }

  const access = await getAdminPortalAccess();
  if (access.kind === "allowed" && access.profile.platformAdmin) redirect("/platform/security");
  if (access.kind === "unavailable") return <AdminDataUnavailableView language={language} />;
  if (access.kind !== "allowed" || !isAdminRole(access.tenant.role)) return <AccessUnavailableView language={language} />;
  const enabledOn = status.enabledAt
    ? new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "long", timeZone: "Europe/Brussels" }).format(status.enabledAt)
    : null;
  return (
    <AdminWorkspace profile={access.profile} role={access.tenant.role} language={language}>
      <div className="admin-page k-admin-page security-page">
        <KCrumbs label={t("Kruimelpad", "Konum")} items={[{ label: t("Dashboard", "Kontrol paneli"), href: "/admin" }, { label: t("Tweestapslogin", "İki adımlı giriş") }]} />
        <KPageHeader title={t("Tweestapslogin", "İki adımlı giriş")}
          description={t("Met een code van je telefoon komt niemand binnen die alleen je wachtwoord kent.",
            "Telefonundaki kod sayesinde sadece parolanı bilen biri giriş yapamaz.")} />
        <TwoFactorSettings enabledOn={enabledOn} recoveryCodesLeft={status.recoveryCodesLeft} />
      </div>
    </AdminWorkspace>
  );
}
