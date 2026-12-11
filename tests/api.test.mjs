import test from "node:test";
import assert from "node:assert/strict";
import { createHandler, MAX_BODY_BYTES } from "../api/app.mjs";
import { validateLead } from "../api/validate.mjs";

const valid = {
  fullName: "سارا محمدی",
  organization: "شهرداری منطقه ۶",
  role: "مدیر فناوری اطلاعات",
  mobile: "۰۹۱۲۳۴۵۶۷۸۹",
  email: "dev@nabzshahr.ir",
  phone: "02112345678",
  message: "برای پایلوت ترافیک تماس بگیرید.",
  consent: true,
};

function harness({ failInserts = false, failHealth = false, limit = 2 } = {}) {
  const inserted = [];
  const errors = [];
  const store = {
    async health() {
      if (failHealth) throw Object.assign(new Error("down"), { code: "ECONNREFUSED" });
    },
    async insertLead(lead) {
      if (failInserts) throw Object.assign(new Error("down"), { code: "08006" });
      inserted.push(lead);
      return "00000000-0000-4000-8000-000000000000";
    },
  };
  const handle = createHandler({
    store,
    now: () => clock,
    limit,
    windowMs: 60_000,
    logger: { error: (...args) => errors.push(args) },
  });
  return { handle, inserted, errors };
}

let clock = 0;
const post = (body, overrides = {}) => ({
  method: "POST",
  path: "/api/leads",
  headers: { "content-type": "application/json", "user-agent": "test" },
  body: typeof body === "string" ? body : JSON.stringify(body),
  client: "203.0.113.7",
  ...overrides,
});

test("the API health route reflects the database", async () => {
  const { handle } = harness();
  const ok = await handle({ method: "GET", path: "/api/health" });
  assert.equal(ok.status, 200);
  assert.deepEqual(JSON.parse(ok.body), { ok: true });
  assert.equal(ok.headers["Cache-Control"], "no-store");

  const down = await harness({ failHealth: true });
  const bad = await down.handle({ method: "GET", path: "/api/health?x=1" });
  assert.equal(bad.status, 503);
  assert.equal(down.errors.length, 1);

  const head = await handle({ method: "HEAD", path: "/api/health" });
  assert.equal(head.status, 200);
  const wrongMethod = await handle({ method: "POST", path: "/api/health" });
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.Allow, "GET, HEAD");
});

test("a valid lead is normalized and inserted once", async () => {
  const { handle, inserted } = harness();
  const result = await handle(post(valid));
  assert.equal(result.status, 201);
  assert.deepEqual(JSON.parse(result.body), { ok: true });
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].mobile, "09123456789");
  assert.equal(inserted[0].phone, "02112345678");
  assert.equal(inserted[0].userAgent, "test");
  assert.equal("consent" in inserted[0], false);
});

test("invalid input is rejected before touching the store", async () => {
  const { handle, inserted } = harness({ limit: 50 });
  const cases = [
    [{ ...valid, consent: false }, "consent"],
    [{ ...valid, fullName: "  س " }, "fullName"],
    [{ ...valid, organization: "" }, "organization"],
    [{ ...valid, mobile: "0812345678" }, "mobile"],
    [{ ...valid, email: "not-an-email" }, "email"],
    [{ ...valid, phone: "09123456789" }, "phone"],
    [{ ...valid, message: "x".repeat(1001) }, "message"],
    [{ ...valid, role: 42 }, "role"],
  ];
  for (const [body, field] of cases) {
    const result = await handle(post(body));
    assert.equal(result.status, 422);
    assert.ok(JSON.parse(result.body).fields.includes(field), `expected ${field}`);
  }
  assert.equal(inserted.length, 0);

  const array = await handle(post([]));
  assert.equal(array.status, 422);
  const broken = await handle(post("{"));
  assert.equal(broken.status, 400);
  const form = await handle(post(valid, { headers: { "content-type": "text/plain" } }));
  assert.equal(form.status, 415);
  const large = await handle(post(valid, { body: "x".repeat(MAX_BODY_BYTES + 1) }));
  assert.equal(large.status, 413);
  const wrongMethod = await handle({ method: "GET", path: "/api/leads" });
  assert.equal(wrongMethod.status, 405);
});

test("rate limiting and database failures degrade safely", async () => {
  clock = 1_000;
  const { handle } = harness();
  assert.equal((await handle(post(valid))).status, 201);
  assert.equal((await handle(post(valid))).status, 201);
  const limited = await handle(post(valid));
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers["Retry-After"]) > 0);

  clock = 120_000;
  const fresh = await handle(post(valid, { client: "198.51.100.9" }));
  assert.equal(fresh.status, 201);

  const down = harness({ failInserts: true });
  const failed = await down.handle(post(valid));
  assert.equal(failed.status, 503);
  assert.equal(down.errors.length, 1);
  assert.equal(JSON.parse(failed.body).error, "unavailable");

  const unknown = await handle({ method: "GET", path: "/nope" });
  assert.equal(unknown.status, 404);
});

test("server validation mirrors the client rules", () => {
  assert.equal(validateLead(valid).value.mobile, "09123456789");
  assert.equal(validateLead({ ...valid, email: "", phone: "" }).value.email, null);
  assert.equal(validateLead({ ...valid, mobile: "+989121234567" }).value.mobile, "09121234567");
  assert.equal(validateLead({ ...valid, mobile: "9121234567" }).value.mobile, "09121234567");
  assert.deepEqual(validateLead(null), { valid: false, errors: ["body"] });
  assert.equal(validateLead({ ...valid, role: 42 }).valid, false);
  assert.equal(validateLead({ ...valid, role: " " }).value.role, null);
  assert.equal(validateLead({ ...valid, role: "" }).valid, true);
});
