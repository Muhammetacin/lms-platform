import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { LogoutButton } from "@/components/logout-button";

export async function PortalAccessNotice({ reason }: { reason: "forbidden" | "unavailable" }) {
  const t = interfaceText(await readInterfaceLanguage());
  const forbidden = reason === "forbidden";

  return (
    <main className="admin-unavailable">
      <section className="admin-unavailable-card portal-access-notice" aria-labelledby="portal-access-title">
        <h1 id="portal-access-title">{forbidden ? t("Geen toegang", "Erişim yok") : t("Leeromgeving tijdelijk niet beschikbaar", "Öğrenme alanı şu anda kullanılamıyor")}</h1>
        <p>{forbidden ? t("Je hebt een actief lidmaatschap nodig om verder te gaan.", "Devam etmek için etkin bir üyeliğe ihtiyacınız var.") : t("Probeer het zo opnieuw.", "Biraz sonra tekrar deneyin.")}</p>
        {forbidden && <a className="back-link" href="/organizations">{t("Organisaties", "Kuruluşlar")}</a>}
        <LogoutButton language="nl" />
      </section>
    </main>
  );
}
