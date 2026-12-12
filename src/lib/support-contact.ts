/** SUPPORT_EMAIL: the address staff mail for technical problems (#46). Unset or invalid = no link. */
export function readSupportEmail(value: string | undefined): string | null {
  const email = value?.trim() ?? "";
  return email.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : null;
}
