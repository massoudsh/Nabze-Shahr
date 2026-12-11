/**
 * HTTP adapter around the lead API.
 *
 * @module api/server
 */

import { createServer } from "node:http";
import { createHandler, MAX_BODY_BYTES } from "./app.mjs";
import { createPgStore, createPool } from "./store.mjs";

const port = Number(process.env.PORT ?? 3000);
const pool = createPool();
const store = createPgStore(pool);
const handle = createHandler({ store });

function clientOf(request) {
  const forwarded = String(request.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  return (process.env.TRUST_PROXY === "1" && forwarded) || request.socket.remoteAddress || "unknown";
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      request.destroy();
      return { tooLarge: true, body: "" };
    }
    chunks.push(chunk);
  }
  return { tooLarge: false, body: Buffer.concat(chunks).toString("utf8") };
}

const server = createServer(async (request, response) => {
  let result;
  try {
    const body = request.method === "POST" ? await readBody(request) : { tooLarge: false, body: "" };
    result = body.tooLarge
      ? { status: 413, headers: { "Content-Type": "application/json; charset=utf-8" }, body: '{"ok":false,"error":"too_large"}' }
      : await handle({
          method: request.method,
          path: request.url,
          headers: request.headers,
          body: body.body,
          client: clientOf(request),
        });
  } catch (error) {
    console.error("request failed", error?.code ?? "unknown");
    result = { status: 500, headers: { "Content-Type": "application/json; charset=utf-8" }, body: '{"ok":false,"error":"server_error"}' };
  }

  response.writeHead(result.status, result.headers);
  response.end(request.method === "HEAD" ? undefined : result.body);
});

server.requestTimeout = 15000;
server.headersTimeout = 10000;

server.listen(port, "0.0.0.0", () => {
  console.log(`lead api listening on ${port}`);
});

async function shutdown(signal) {
  console.log(`received ${signal}, shutting down`);
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
