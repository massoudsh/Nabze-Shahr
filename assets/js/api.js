/**
 * Browser client for the lead API.
 *
 * The page stays fully static: when the API is not reachable (file://, static
 * hosting, or an outage) the form keeps its local demo behaviour. When it is
 * reachable, leads are stored in Postgres behind the same origin.
 *
 * @module apiClient
 */

const ENDPOINT = "/api";

/**
 * @returns {Promise<boolean>} Whether the API answered its health check.
 */
export async function probeBackend() {
  if (typeof fetch !== "function") return false;
  try {
    const response = await fetch(`${ENDPOINT}/health`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * @param {object} payload Validated lead payload (docs/lead-payload.md).
 * @returns {Promise<void>} Resolves only when the lead was stored.
 */
export async function submitLeadToServer(payload) {
  const response = await fetch(`${ENDPOINT}/leads`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`lead failed: ${response.status}`);
}
