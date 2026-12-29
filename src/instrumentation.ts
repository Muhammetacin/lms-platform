/** v2.0.45: a stack in the log names our own files instead of the bundled ones. The build already writes the source maps. */
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") process.setSourceMapsEnabled(true);
}
