import { LogoutButton } from "@/components/logout-button";

export function PortalAccessNotice({ reason }: { reason: "forbidden" | "unavailable" }) {
  const forbidden = reason === "forbidden";

  return (
    <main className="admin-unavailable">
      <section className="admin-unavailable-card portal-access-notice" aria-labelledby="portal-access-title">
        <h1 id="portal-access-title">{forbidden ? "Geen toegang" : "Leeromgeving tijdelijk niet beschikbaar"}</h1>
        <p>{forbidden ? "Je hebt een actief lidmaatschap nodig om verder te gaan." : "Probeer het zo opnieuw."}</p>
        <LogoutButton language="nl" />
      </section>
    </main>
  );
}
