export type LearnerSection = "home" | "catalog" | "profile" | "leaderboard" | "classbook";

/**
 * v1.1.8: welk menu-item van de leeromgeving actief is, afgeleid van het adres in de browser.
 * Een cursus, quiz of taak hoort bij Mijn cursussen; het profiel van een andere leerling bij het Scorebord.
 */
export function learnerSection(pathname: string): LearnerSection | null {
  if (pathname === "/learn" || pathname.startsWith("/learn/courses/")) return "home";
  if (pathname === "/learn/catalog" || pathname.startsWith("/learn/catalog/")) return "catalog";
  if (pathname === "/learn/profile") return "profile";
  if (pathname === "/learn/leaderboard" || pathname.startsWith("/learn/profiles/")) return "leaderboard";
  if (pathname === "/learn/klasboek") return "classbook";
  return null;
}
