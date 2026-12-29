import { readJsonBody } from "./auth-core.ts";
import type { TransactionalEmail } from "./email-delivery-core.ts";
import { readSupportEmail } from "./support-contact.ts";
import { logFailure } from "./log-failure.ts";

/** Demo-aanvragen van de losse website (docs/website.md). Er wordt niets bewaard: de aanvraag gaat als mail naar Kademe. */
export type DemoRequest = { name: string; school: string; email: string; phone: string; size: string; language: "tr" | "nl" };

const sizes: Record<string, string> = { "50": "Tot 50", "150": "51 tot 150", "300": "151 tot 300", "500": "301 tot 500", "501": "Meer dan 500" };
const headers = { "Cache-Control": "no-store", Vary: "Origin" };

export function parseDemoRequest(input: unknown): DemoRequest | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const values = input as Record<string, unknown>;
  const line = (name: string) => {
    const value = values[name];
    if (typeof value !== "string") return null;
    const text = value.trim();
    return text.length <= 120 && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(text) ? text : null;
  };
  const [name, school, phone] = [line("name"), line("school"), values.phone === undefined ? "" : line("phone")];
  const email = readSupportEmail(line("email") ?? undefined);
  const { size, language } = values;
  if (!name || !school || phone === null || !email) return null;
  if (typeof size !== "string" || !Object.hasOwn(sizes, size) || (language !== "tr" && language !== "nl")) return null;
  return { name, school, email, phone, size, language };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

/** De mail aan Kademe zelf; beantwoorden gaat rechtstreeks naar de aanvrager. */
export function createDemoRequestEmail(request: DemoRequest, recipient: string): TransactionalEmail {
  const rows: [string, string][] = [
    ["Naam", request.name],
    ["School", request.school],
    ["E-mailadres", request.email],
    ["Telefoon of WhatsApp", request.phone || "Niet ingevuld"],
    ["Aantal leerlingen", sizes[request.size]!],
    ["Taal van de demo", request.language === "tr" ? "Turks" : "Nederlands"],
  ];
  return {
    to: recipient,
    replyTo: request.email,
    subject: `Demo-aanvraag: ${request.school}`,
    text: ["Nieuwe demo-aanvraag via de website.", "", ...rows.map(([label, value]) => `${label}: ${value}`), "", "Beantwoord deze mail om de aanvrager te antwoorden."].join("\n"),
    html: `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Demo-aanvraag</title></head><body style="font-family:Arial,Helvetica,sans-serif;color:#17231e;font-size:16px;line-height:1.6;"><h1 style="font-size:22px;">Nieuwe demo-aanvraag</h1><table cellpadding="6" style="border-collapse:collapse;">${rows.map(([label, value]) => `<tr><th align="left" valign="top">${label}</th><td>${escapeHtml(value)}</td></tr>`).join("")}</table><p>Beantwoord deze mail om de aanvrager te antwoorden.</p></body></html>`,
  };
}

/** WEBSITE_ORIGIN: het adres van de website, bv. https://www.kademe.online. */
export function readWebsiteOrigin(value: string | undefined): string | null {
  try {
    const url = new URL(value?.trim() ?? "");
    const local = url.protocol === "http:" && url.hostname === "localhost";
    return url.protocol === "https:" || local ? url.origin : null;
  } catch {
    return null;
  }
}

export type DemoRequestSettings = { origin: string | null; recipient: string | null; emailAvailable: boolean };
type Dependencies = {
  settings: DemoRequestSettings;
  /** false = te veel aanvragen in korte tijd. */
  reserve: (request: Request, email: string) => Promise<boolean>;
  send: (email: TransactionalEmail) => Promise<void>;
};

/** Alleen de website mag het formulier versturen; zonder instellingen bestaat het adres niet. */
function originHeaders(request: Request, { origin, recipient }: DemoRequestSettings): Record<string, string> | Response {
  if (!origin || !recipient) return Response.json({ error: "not_found" }, { status: 404, headers });
  if (request.headers.get("origin") !== origin) return Response.json({ error: "invalid_request" }, { status: 403, headers });
  return { ...headers, "Access-Control-Allow-Origin": origin };
}

/** De browser vraagt eerst of de website (een ander adres) mag versturen. */
export function answerDemoRequestPreflight(request: Request, settings: DemoRequestSettings): Response {
  const allowed = originHeaders(request, settings);
  if (allowed instanceof Response) return allowed;
  return new Response(null, {
    status: 204,
    headers: { ...allowed, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" },
  });
}

export async function handleDemoRequest(request: Request, { settings, reserve, send }: Dependencies): Promise<Response> {
  const allowed = originHeaders(request, settings);
  if (allowed instanceof Response) return allowed;
  const answer = (error: string, status: number, extra = {}) => Response.json({ error }, { status, headers: { ...allowed, ...extra } });
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") return answer("invalid_request", 415);
  const demo = parseDemoRequest(await readJsonBody(request, 4096));
  if (!demo) return answer("invalid_request", 400);
  if (!settings.emailAvailable) return answer("demo_unavailable", 503);
  try {
    if (!await reserve(request, demo.email.toLowerCase())) return answer("demo_rate_limited", 429, { "Retry-After": "300" });
    // Pas "gelukt" zeggen als de mailprovider de aanvraag heeft aangenomen: er is geen andere kopie.
    await send(createDemoRequestEmail(demo, settings.recipient!));
    return new Response(null, { status: 204, headers: allowed });
  } catch (error) {
    logFailure("Demo request could not be delivered.", error);
    return answer("demo_unavailable", 503);
  }
}
