import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

const sectionById = (id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start > -1, `expected a #${id} section`);
  return html.slice(start, html.indexOf("</section>", start));
};

const rivals = sectionById("rivals");
const capabilities = sectionById("capabilities");

test("the rivals section names five Iranian and five international competitors", () => {
  for (const name of ["سامان‌شهر", "iAPP", "مای‌تهران", "فراگارد", "کانکت شریف"]) {
    assert.ok(rivals.includes(`<strong>${name}</strong>`), `missing Iranian rival: ${name}`);
  }
  for (const name of ["Esri ArcGIS Urban", "Bentley iTwin", "Siemens Xcelerator", "NVIDIA Omniverse", "TwinUp · IDVlabs"]) {
    assert.ok(rivals.includes(`<strong>${name}</strong>`), `missing international rival: ${name}`);
  }
  assert.equal((rivals.match(/<li><strong>/g) ?? []).length, 10);
});

test("the rivals section states the five extracted capabilities follow", () => {
  assert.match(rivals, /پنج قابلیت/);
});

test("the capability lab has five tabs wired to five panels", () => {
  const tabs = [...capabilities.matchAll(/role="tab"[^>]*aria-controls="([^"]+)"/g)].map((m) => m[1]);
  const panels = [...capabilities.matchAll(/role="tabpanel" id="([^"]+)"/g)].map((m) => m[1]);

  assert.equal(tabs.length, 5);
  assert.deepEqual(tabs.sort(), panels.sort());
  for (const panel of panels) {
    assert.ok(capabilities.includes(`aria-labelledby="capTab-${panel.replace("capPanel-", "")}"`));
  }
});

test("only the first panel is visible on load", () => {
  const panels = [...capabilities.matchAll(/<div role="tabpanel"[^>]*>/g)].map((m) => m[0]);
  const hidden = panels.filter((tag) => tag.includes("hidden"));
  assert.equal(panels.length, 5);
  assert.equal(hidden.length, 4);
  assert.equal(panels[0].includes("hidden"), false);
});

test("each capability credits the rival it was modelled on", () => {
  const sources = [...capabilities.matchAll(/class="cap-source">([^<]+)</g)].map((m) => m[1].trim());
  assert.equal(sources.length, 5);
  for (const source of sources) assert.match(source, /^الگو:/);
});

test("each capability demo renders its distinguishing content", () => {
  // A/B comparison table with better/worse verdicts.
  assert.match(capabilities, /cap-compare/);
  assert.match(capabilities, /cap-chip better/);
  assert.match(capabilities, /cap-chip worse/);

  // Multi-channel intake with a unified total.
  assert.match(capabilities, /cap-channels/);
  assert.match(capabilities, /یک صف واحد/);

  // Permit compliance with pass/fail rules and a verdict.
  assert.match(capabilities, /cap-checks/);
  assert.match(capabilities, /cap-verdict fail/);

  // Vision inspection with confidence and severity.
  assert.match(capabilities, /cap-detect/);
  assert.equal((capabilities.match(/class="sev /g) ?? []).length, 4);

  // Participatory planning with stances and topic sentiment.
  assert.match(capabilities, /cap-stances/);
  assert.match(capabilities, /sentiment concern/);
});

test("the demo ratings use Persian digits, not ASCII", () => {
  const demoRatings = capabilities.match(/٪[۰-۹]+/g) ?? [];
  assert.ok(demoRatings.length >= 10, "expected Persian-digit percentages");
  assert.doesNotMatch(capabilities, /٪\d/);
});

/* ---------------------------------------------------------------- *
 * Tab interaction
 * ---------------------------------------------------------------- */

async function loadLab() {
  const elements = new Map();
  const tabs = [];

  const make = (id) => {
    const store = {};
    const attrs = {};
    const el = {
      id,
      textContent: "",
      className: "",
      hidden: id !== "capPanel-compare",
      tabIndex: 0,
      dataset: {},
      addEventListener(type, fn) {
        store[type] = fn;
      },
      setAttribute(name, value) {
        attrs[name] = value;
      },
      getAttribute(name) {
        return attrs[name] ?? null;
      },
      focus() {
        globalThis.__focused = id;
      },
      classList: { toggle() {}, contains: () => false, remove() {} },
      store,
      attrs,
    };
    return el;
  };

  const caps = ["compare", "intake", "permit", "vision", "plan"];
  caps.forEach((cap, index) => {
    const tab = make(`capTab-${cap}`);
    tab.dataset.cap = cap;
    tab.textContent = `cap-${cap}`;
    tab.setAttribute("aria-controls", `capPanel-${cap}`);
    tab.setAttribute("aria-selected", String(index === 0));
    tab.tabIndex = index === 0 ? 0 : -1;
    tab.setAttribute("tabindex", String(tab.tabIndex));
    tabs.push(tab);
    elements.set(`capPanel-${cap}`, make(`capPanel-${cap}`));
  });

  elements.set("demoStatus", make("demoStatus"));

  globalThis.location = { protocol: "http:" };
  globalThis.fetch = async (url) => ({
    ok: true,
    json: async () => JSON.parse(await readFile(new URL(`../${url}`, import.meta.url), "utf8")),
  });
  globalThis.window = { setTimeout };

  const nav = make("nav");
  nav.querySelectorAll = () => [];

  globalThis.document = {
    getElementById: (id) => {
      if (!elements.has(id)) elements.set(id, make(id));
      return elements.get(id);
    },
    querySelector: (selector) => (selector === ".main-nav" ? nav : null),
    querySelectorAll: (selector) => (selector === '[role="tab"][data-cap]' ? tabs : []),
  };

  await import(`../assets/js/script.js?lab=${process.pid}-${Math.random()}`);
  await new Promise((resolve) => setTimeout(resolve, 10));

  return {
    tabs,
    panels: elements,
    click: (tab) => tab.store.click(),
    key: (tab, key) => tab.store.keydown({ key, preventDefault() {} }),
    selected: () => tabs.filter((tab) => tab.getAttribute("aria-selected") === "true").map((tab) => tab.dataset.cap),
    visible: () => caps.filter((cap) => !elements.get(`capPanel-${cap}`).hidden),
  };
}

test("clicking a capability tab selects it and shows only its panel", async () => {
  const lab = await loadLab();

  assert.deepEqual(lab.selected(), ["compare"]);
  assert.deepEqual(lab.visible(), ["compare"]);

  lab.click(lab.tabs[2]); // permit
  assert.deepEqual(lab.selected(), ["permit"]);
  assert.deepEqual(lab.visible(), ["permit"]);
  assert.equal(lab.tabs[2].tabIndex, 0);
  assert.equal(lab.tabs[0].tabIndex, -1);
});

test("capability tabs support RTL arrow keys, Home and End", async () => {
  const lab = await loadLab();

  lab.key(lab.tabs[0], "ArrowLeft"); // RTL: advances
  assert.deepEqual(lab.selected(), ["intake"]);

  lab.key(lab.tabs[4], "ArrowLeft"); // wraps to first
  assert.deepEqual(lab.selected(), ["compare"]);

  lab.key(lab.tabs[0], "End");
  assert.deepEqual(lab.selected(), ["plan"]);

  lab.key(lab.tabs[4], "Home");
  assert.deepEqual(lab.selected(), ["compare"]);
});
