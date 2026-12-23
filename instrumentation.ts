/**
 * Next.js server startup hook. Validates security-relevant environment
 * variables before the instance starts handling requests.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateServerEnv } = await import("./lib/server/env");
    validateServerEnv();
  }
}
