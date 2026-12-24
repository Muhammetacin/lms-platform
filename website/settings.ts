/**
 * Instellingen van de website, gelezen tijdens het bouwen (zie docs/website.md). Leeg = nog niet bekend:
 * zonder adres vragen we zoekmachines om de website over te slaan, zonder aanmeldpagina is er geen link
 * Inloggen, en zonder formulieradres zegt het formulier eerlijk dat er niets verstuurd is.
 */
export const websiteUrl = process.env.NEXT_PUBLIC_WEBSITE_URL || undefined;
export const loginUrl = process.env.NEXT_PUBLIC_WEBSITE_LOGIN_URL || undefined;
/** Beslist op 24-12-2026; staat alleen op de pagina als het formulier verstuurt. */
export const contactEmail = "contact@kademe.online";
export const demoFormUrl = process.env.NEXT_PUBLIC_WEBSITE_FORM_URL || undefined;
