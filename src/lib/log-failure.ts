type FailureFields = { code?: unknown; status?: unknown; digest?: unknown; meta?: { modelName?: unknown; driverAdapterError?: { cause?: { kind?: unknown; originalCode?: unknown } } } };

const word = (value: unknown) => typeof value === "string" && /^\w{1,40}$/.test(value) ? value : undefined;

/**
 * v2.0.45: one line per failure with the kind of error, the database code and the place in the code.
 * Never the message of the error itself: database errors can repeat names, addresses and answers.
 */
export function failureDetails(error: unknown) {
  if (!(error instanceof Error)) return { kind: typeof error };
  const { code, status, meta } = error as Error & FailureFields;
  const cause = meta?.driverAdapterError?.cause;
  // The stack repeats the message first; only the "at …" lines are places.
  const places = (error.stack ?? "").replace(error.message, "").split("\n").filter((line) => /^\s+at \S/.test(line)).map((line) => line.trim());
  const own = places.filter((line) => !/node_modules|node:/.test(line));
  const details = {
    kind: error.name,
    code: word(code),
    status: typeof status === "number" ? status : undefined,
    model: word(meta?.modelName),
    database: word(cause?.originalCode) ?? word(cause?.kind),
    place: (own.length ? own : places).slice(0, 4),
  };
  return Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined));
}

export function logFailure(message: string, error: unknown, details: Record<string, unknown> = {}) {
  // Next.js throws its own marked errors to steer rendering; they are not failures.
  if (error instanceof Error && typeof (error as Error & FailureFields).digest === "string") return;
  console.error(message, { ...details, ...failureDetails(error) });
}
