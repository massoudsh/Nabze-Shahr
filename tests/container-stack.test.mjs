import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const compose = read("compose.yaml");
const schema = read("db/init/002-schema.sql");
const role = read("db/init/001-app-role.sh");
const nginx = read("nginx/default.conf");

test("compose runs web, api, and db with health-gated startup", () => {
  assert.match(compose, /^\s{2}web:/m);
  assert.match(compose, /^\s{2}api:/m);
  assert.match(compose, /^\s{2}db:/m);
  assert.match(compose, /image: postgres:17-alpine/);
  assert.match(compose, /db-data:\/var\/lib\/postgresql\/data/);
  assert.match(compose, /PGPASSWORD: "?\$\{POSTGRES_APP_PASSWORD:\?/);
  assert.match(compose, /depends_on:\n\s+db:\n\s+condition: service_healthy/);
  assert.match(compose, /depends_on:\n\s+api:\n\s+condition: service_healthy/);
  assert.match(compose, /read_only: true/);
  // The database must not be published to the host.
  assert.doesNotMatch(compose, /5432:5432/);
  assert.doesNotMatch(compose, /POSTGRES_PASSWORD: postgres/);
});

test("the database enforces the same limits as the API and least privilege", () => {
  assert.match(schema, /CREATE TABLE leads/);
  assert.match(schema, /mobile\s+text NOT NULL CHECK \(mobile ~ '\^09\[0-9\]\{9\}\$'\)/);
  assert.match(schema, /consent\s+boolean NOT NULL CHECK \(consent\)/);
  assert.match(schema, /GRANT INSERT ON leads TO nabz_app/);
  assert.doesNotMatch(schema, /GRANT (SELECT|UPDATE|DELETE)/);
  assert.match(role, /CREATE ROLE nabz_app LOGIN PASSWORD/);
  assert.match(role, /SET statement_timeout/);
});

test("nginx proxies the API on the same origin", () => {
  assert.match(nginx, /location \/api\/ \{[\s\S]*set \$api_upstream http:\/\/api:3000;[\s\S]*proxy_pass \$api_upstream;/);
  assert.match(nginx, /client_max_body_size 16k;/);
});

test("the API image installs locked production dependencies and runs unprivileged", () => {
  const dockerfile = read("api/Dockerfile");
  assert.match(dockerfile, /npm ci --omit=dev/);
  assert.match(dockerfile, /USER node/);
  assert.match(dockerfile, /HEALTHCHECK[\s\S]*\/api\/health/);
  const lock = JSON.parse(read("api/package-lock.json"));
  assert.ok(lock.packages["node_modules/pg"]);
});
