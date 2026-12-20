/** Kademe 2.0 (LMS-168, #207): instellingen voor de schermafbeeldingstests. */
export const VISUAL_FROZEN_TIME = "2026-12-19T10:00:00+01:00";
export const VISUAL_TIME_ZONE = "Europe/Brussels";
export const VISUAL_CLIENT_IP_HEADER = "x-visual-client-ip";

export function readVisualEnvironment(env: NodeJS.ProcessEnv) {
  const databaseUrl = env.VISUAL_DATABASE_URL;
  if (!databaseUrl) throw new Error("VISUAL_DATABASE_URL is required for the visual tests.");
  const url = new URL(databaseUrl);
  // De demo-seed wist en herbouwt de demoschool: nooit tegen een gedeelde of echte database.
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error("VISUAL_DATABASE_URL must point to a local database (127.0.0.1 or localhost).");
  }
  if (env.APP_ENV === "production" || env.RAILWAY_ENVIRONMENT_NAME) {
    throw new Error("The visual tests never run in a deployed environment.");
  }
  const password = env.VISUAL_DEMO_PASSWORD ?? "visual-demo-password-2026";
  // NEXT_PUBLIC_APP_URL zit vast in de build: bouw met dezelfde waarde als VISUAL_BASE_URL.
  const baseURL = env.VISUAL_BASE_URL ?? "http://127.0.0.1:3200";
  const { hostname, port } = new URL(baseURL);
  return { databaseUrl, password, baseURL, hostname, port: Number(port || 80) };
}
