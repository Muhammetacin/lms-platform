import { redirect } from "next/navigation";
import { AccessUnavailableView, AdminDataUnavailableView } from "@/components/admin-portal-view";
import { AdminWorkspace } from "@/components/admin-workspace";
import { KCrumbs, KPageHeader } from "@/components/kademe-ui";
import { TwoFactorSettings } from "@/components/two-factor-settings";
import { getAdminPortalAccess } from "@/lib/admin-portal-server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { interfaceLocale, interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { requirePrivacyConsent } from "@/lib/privacy-consent-server";
import { getTwoFactorStore } from "@/lib/two-factor-server";
import "../../admin/dashboard.css";
import { logFailure } from "@/lib/log-failure";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata() {
  return { title: interfaceText(await readInterfaceLanguage())("Tweestapslogin | Kademe", "İki adımlı giriş | Kademe") };
}

/** LMS-189 (#268): de platformbeheerder zet de tweede stap bij het aanmelden aan of uit, alleen voor zichzelf. */
export default async function PlatformSecurityPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  await requirePrivacyConsent();
  const [language, access] = await Promise.all([readInterfaceLanguage(), getAdminPortalAccess()]);
  const t = interfaceText(language);
  let status: { enabledAt: Date | null; recoveryCodesLeft: number } | null;
  try {
    const { db } = await import("@/lib/db");
    const account = await db.user.findUnique({ where: { id: user.id }, select: { platformAdmin: true } });
    status = account?.platformAdmin ? await (await getTwoFactorStore()).status(user.id) : null;
  } catch (error) {
    logFailure("Page could not be loaded.", error, { page: "/platform/security" });
    return <AdminDataUnavailableView language={language} />;
  }
  if (!status) return <AccessUnavailableView language={language} />;
  const enabledOn = status.enabledAt
    ? new Intl.DateTimeFormat(interfaceLocale(language), { dateStyle: "long", timeZone: "Europe/Brussels" }).format(status.enabledAt)
    : null;
  const content = (
    <div className="admin-page k-admin-page security-page">
      <KCrumbs label={t("Kruimelpad", "Konum")} items={[{ label: t("Start", "Başlangıç"), href: "/platform" }, { label: t("Tweestapslogin", "İki adımlı giriş") }]} />
      <KPageHeader eyebrow={t("Platform", "Platform")} title={t("Tweestapslogin", "İki adımlı giriş")}
        description={t("Jij kunt bij alle scholen. Met een code van je telefoon komt niemand binnen die alleen je wachtwoord kent.",
          "Tüm okullara erişebiliyorsun. Telefonundaki kod sayesinde sadece parolanı bilen biri giriş yapamaz.")
          + (enabledOn ? "" : t(" Zet hem aan vóór de eerste echte leerling in Kademe staat.", " İlk gerçek öğrenci Kademe'ye eklenmeden önce aç."))} />
      <TwoFactorSettings enabledOn={enabledOn} recoveryCodesLeft={status.recoveryCodesLeft} />
    </div>
  );
  if (access.kind === "allowed") return <AdminWorkspace profile={access.profile} role={access.tenant.role} language={language}>{content}</AdminWorkspace>;
  return (
    <AdminWorkspace profile={{ name: user.name, email: user.email, organizationName: t("Alle scholen", "Tüm okullar"), platformAdmin: true }} language={language}>
      {content}
    </AdminWorkspace>
  );
}
