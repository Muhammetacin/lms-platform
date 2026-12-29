export function requireDatabaseUrl(value = process.env.DATABASE_URL): string {
  if (!value) {
    throw new Error("DATABASE_URL is required. Set it in an ignored local environment file.");
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }

  if ((parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") || !parsed.hostname || !parsed.pathname.slice(1)) {
    throw new Error("DATABASE_URL must identify a PostgreSQL host and database.");
  }

  return value;
}

/**
 * v2.0.45: a stuck query may not hold one of the 10 shared connections forever. Waiting for a free connection stops
 * after 10 seconds, one statement after 20. Work that may take longer raises it with SET LOCAL statement_timeout.
 */
export const databaseTimeouts = { connectionTimeoutMillis: 10_000, statement_timeout: 20_000 };
