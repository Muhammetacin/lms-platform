/** De pagina waar iemand na het aanmelden naartoe wou, of null. Alleen pagina's van de leeromgeving en het beheer binnen Kademe. */
export function parseLoginDestination(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(value, "https://kademe.invalid");
  } catch {
    return null;
  }
  // De URL is hier al genormaliseerd: "/learn/..//vreemd.example" en "/\vreemd.example" vallen dus af.
  if (url.origin !== "https://kademe.invalid" || !/^\/(learn|admin)\/./.test(url.pathname)) return null;
  return url.pathname + url.search;
}
