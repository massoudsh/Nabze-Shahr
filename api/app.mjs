/**
 * HTTP routing for the lead API, independent of Node's http module.
 *
 * `createHandler` returns `(request) => response` so the routes can be tested
 * without sockets or a database. `server.mjs` adapts real requests to it.
 *
 * @module api/app
 */

import { validateLead } from "./validate.mjs";

export const MAX_BODY_BYTES = 16 * 1024;
export const WINDOW_MS = 10 * 60 * 1000;
export const WINDOW_LIMIT = 10;

const JSON_TYPE = "application/json; charset=utf-8";

function response(status, body, extraHeaders = {}) {
  return {
    status,
    headers: {
      "Content-Type": JSON_TYPE,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

function header(headers, name) {
  const key = Object.keys(headers ?? {}).find((item) => item.toLowerCase() === name);
  return key ? String(headers[key]) : "";
}

export function createHandler({
  store,
  now = () => Date.now(),
  logger = console,
  limit = WINDOW_LIMIT,
  windowMs = WINDOW_MS,
  maxTracked = 5000,
}) {
  const attempts = new Map();

  // Basic per-client limit: bounds a single memory-only process, not a cluster.
  function throttled(client) {
    const key = client || "unknown";
    const time = now();
    const entry = attempts.get(key);
    if (!entry || time - entry.start >= windowMs) {
      if (attempts.size >= maxTracked) {
        for (const [tracked, value] of attempts) {
          if (time - value.start >= windowMs) attempts.delete(tracked);
        }
        if (attempts.size >= maxTracked) return true;
      }
      attempts.set(key, { start: time, count: 1 });
      return false;
    }
    entry.count += 1;
    return entry.count > limit;
  }

  async function getHealth() {
    try {
      await store.health();
      return response(200, { ok: true });
    } catch (error) {
      logger.error("health check failed", error?.code ?? "unknown");
      return response(503, { ok: false, error: "unavailable" });
    }
  }

  async function postLead(request) {
    const size = Buffer.byteLength(request.body ?? "", "utf8");
    if (size > MAX_BODY_BYTES) return response(413, { ok: false, error: "too_large" });
    if (!header(request.headers, "content-type").toLowerCase().startsWith("application/json")) {
      return response(415, { ok: false, error: "unsupported_media_type" });
    }
    if (throttled(String(request.client ?? "").slice(0, 64))) {
      return response(429, { ok: false, error: "rate_limited" }, { "Retry-After": String(Math.ceil(windowMs / 1000)) });
    }

    let payload;
    try {
      payload = JSON.parse(request.body || "null");
    } catch {
      return response(400, { ok: false, error: "invalid_json" });
    }

    const result = validateLead(payload);
    if (!result.valid) return response(422, { ok: false, error: "invalid", fields: result.errors });

    try {
      await store.insertLead({
        ...result.value,
        userAgent: String(header(request.headers, "user-agent")).slice(0, 300) || null,
      });
    } catch (error) {
      logger.error("lead insert failed", error?.code ?? "unknown");
      return response(503, { ok: false, error: "unavailable" });
    }
    return response(201, { ok: true });
  }

  return async function handler(request = {}) {
    const method = String(request.method ?? "GET").toUpperCase();
    const pathname = String(request.path ?? "/").split("?")[0];

    if (pathname === "/api/health") {
      if (method !== "GET" && method !== "HEAD") return response(405, { ok: false, error: "method_not_allowed" }, { Allow: "GET, HEAD" });
      return getHealth();
    }
    if (pathname === "/api/leads") {
      if (method !== "POST") return response(405, { ok: false, error: "method_not_allowed" }, { Allow: "POST" });
      return postLead(request);
    }
    return response(404, { ok: false, error: "not_found" });
  };
}
