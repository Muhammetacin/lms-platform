import { redirect } from "next/navigation";
import { LanguagePicker } from "@/components/interface-language";
import { LogoutButton } from "@/components/logout-button";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { listOrganizations } from "@/lib/organization-directory";
import { canManageOrganizationSettings } from "@/lib/organization-directory-policy";
import { getTenantContext, TenantContextError } from "@/lib/tenant-context";
import { updateOrganization } from "./actions";

export default async function OrganizationsPage({ searchParams }: {
  searchParams: Promise<{ status?: string; organization?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const [language, directory, tenant, { status, organization }] = await Promise.all([
    readInterfaceLanguage(),
    listOrganizations(user.id),
    getTenantContext().catch((error: unknown) => {
      if (error instanceof TenantContextError && error.status === 403) return null;
      throw error;
    }),
    searchParams,
  ]);
  const t = interfaceText(language);
  const title = t("Organisaties", "Kuruluşlar");
  const notices = {
    created: t("Organisatie aangemaakt.", "Kuruluş oluşturuldu."),
    renamed: t("Organisatienaam opgeslagen.", "Kuruluş adı kaydedildi."),
    archived: t("Organisatie verwijderd. Je kunt ze herstellen.", "Kuruluş kaldırıldı. Geri yükleyebilirsiniz."),
    restored: t("Organisatie hersteld.", "Kuruluş geri yüklendi."),
    invalid: t("Gebruik een naam van 2 tot 120 tekens.", "2 ile 120 karakter arasında bir ad kullanın."),
    invalid_confirmation: t("Typ de huidige organisatienaam exact over.", "Kuruluşun mevcut adını aynen yazın."),
    forbidden: t("Je hebt geen toegang tot deze actie.", "Bu işlemi yapma yetkiniz yok."),
    unavailable: t("De wijziging kon niet worden opgeslagen. Probeer opnieuw.", "Değişiklik kaydedilemedi. Tekrar deneyin."),
  };
  const isError = status === "invalid" || status === "invalid_confirmation" || status === "forbidden" || status === "unavailable";
  const notice = status && Object.hasOwn(notices, status) ? notices[status as keyof typeof notices] : null;
  const active = directory.organizations.filter(({ archivedAt }) => !archivedAt);
  const archived = directory.organizations.filter(({ archivedAt }) => archivedAt);
  const nameLabel = t("Organisatienaam", "Kuruluş adı");

  return (
    <div className="learner-shell">
      <header className="learner-header">
        <div className="learner-header-inner">
          {tenant && <a className="learner-text-link" href={tenant.role === "MEMBER" ? "/learn" : "/admin"}>
            {t("Naar mijn omgeving", "Alanıma git")}
          </a>}
          <div className="learner-header-actions">
            <LanguagePicker />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="learner-main organization-directory">
        <h1>{title}</h1>
        {notice && <p className={isError ? "field-error" : undefined}
          role={isError ? "alert" : "status"}>{notice}</p>}
        <section aria-labelledby="active-organizations">
          <h2 id="active-organizations">{t("Actieve organisaties", "Etkin kuruluşlar")}</h2>
          {active.length === 0 && <p>{t("Er zijn geen actieve organisaties beschikbaar.", "Kullanılabilir etkin kuruluş yok.")}</p>}
          <ul className="organization-list">
            {active.map(({ id, name, memberships }) => {
              const role = memberships[0]?.role;
              const selected = id === tenant?.organizationId;
              return (
                <li key={id} className="course-form-card organization-card">
                  <h3>{name}</h3>
                  {selected && <p>{t("Huidige organisatie", "Mevcut kuruluş")}</p>}
                  {role && !selected && (
                    <form action={updateOrganization}>
                      <input type="hidden" name="organizationId" value={id} />
                      <button className="primary-action" name="operation" value="select"
                        aria-label={`${t("Selecteer", "Seç")}: ${name}`}>
                        {t("Selecteren", "Seç")}
                      </button>
                    </form>
                  )}
                  {canManageOrganizationSettings(directory.platformAdmin, role) && (
                    <details>
                      <summary>{t("Naam wijzigen", "Adı değiştir")}</summary>
                      <form action={updateOrganization} className="organization-form">
                        <input type="hidden" name="organizationId" value={id} />
                        <label className="form-field">
                          {nameLabel}
                          <input name="name" defaultValue={name} required minLength={2} maxLength={240} />
                        </label>
                        <button className="secondary-action" name="operation" value="rename">{t("Naam opslaan", "Adı kaydet")}</button>
                      </form>
                    </details>
                  )}
                  {directory.platformAdmin && (
                    <details open={status === "invalid_confirmation" && organization === id || undefined}>
                      <summary>{t("Organisatie verwijderen", "Kuruluşu kaldır")}</summary>
                      <form action={updateOrganization} className="organization-form">
                        <input type="hidden" name="organizationId" value={id} />
                        <p>{t("Leden verliezen toegang totdat je de organisatie herstelt.", "Kuruluş geri yüklenene kadar üyeler erişimi kaybeder.")}</p>
                        <label className="form-field">
                          {t("Typ de organisatienaam ter bevestiging", "Onaylamak için kuruluşun adını yazın")}
                          <input name="name" required maxLength={240} autoComplete="off" />
                        </label>
                        <button className="secondary-action" name="operation" value="archive">{t("Verwijderen bevestigen", "Kaldırmayı onayla")}</button>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        {directory.platformAdmin && (
          <>
            <section aria-labelledby="create-organization" className="course-form-card organization-card">
              <h2 id="create-organization">{t("Organisatie aanmaken", "Kuruluş oluştur")}</h2>
              <form action={updateOrganization} className="organization-form">
                <label className="form-field">
                  {nameLabel}
                  <input name="name" required minLength={2} maxLength={240} />
                </label>
                <button className="primary-action" name="operation" value="create">{t("Aanmaken", "Oluştur")}</button>
              </form>
            </section>
            {archived.length > 0 && (
              <section aria-labelledby="archived-organizations">
                <h2 id="archived-organizations">{t("Verwijderde organisaties", "Kaldırılan kuruluşlar")}</h2>
                <ul className="organization-list">
                  {archived.map(({ id, name }) => (
                    <li key={id} className="course-form-card organization-card">
                      <h3>{name}</h3>
                      <form action={updateOrganization}>
                        <input type="hidden" name="organizationId" value={id} />
                        <button className="secondary-action" name="operation" value="restore"
                          aria-label={`${t("Herstel", "Geri yükle")}: ${name}`}>{t("Herstellen", "Geri yükle")}</button>
                      </form>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
