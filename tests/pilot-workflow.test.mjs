import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function node() {
  const listeners = new Map();
  return {
    value: "", dataset: {}, attributes: {}, files: [], children: [],
    addEventListener(event, callback) { listeners.set(event, callback); },
    async fire(event) { await listeners.get(event)?.(); },
    setAttribute(name, value) { this.attributes[name] = value; },
    replaceChildren(...children) { this.children = children; },
    add(child) { this.children.push(child); },
    insertRow() { return { insertCell: node }; },
    focus() {},
  };
}

test("pilot wires map, slider, local import, printing and review into one workflow", async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const ids = new Map([...html.matchAll(/\bid="(pilot[^"]+)"/g)].map(([, id]) => [id, node()]));
  const get = (id) => ids.get(id);
  const zones = ["west", "center", "east"].map((pilotZone) => ({ ...node(), dataset: { pilotZone } }));
  const actions = ["submitted", "approved", "returned"].map((pilotReview) => ({ ...node(), dataset: { pilotReview } }));
  get("pilotApp").querySelectorAll = () => zones;
  get("pilotReviewDetails").querySelectorAll = () => actions;
  get("pilotTrips").value = "2";
  const classes = new Set(), records = new Map();
  globalThis.document = { getElementById: get, createElement: node, body: { classList: { add: (value) => classes.add(value), remove: (value) => classes.delete(value) } } };
  globalThis.Option = function (text, value, _, selected) { Object.assign(this, { text, value, selected }); };
  globalThis.window = Object.assign(node(), {
    localStorage: { getItem: (key) => records.get(key) ?? null, setItem: (key, value) => records.set(key, value) },
    print: () => assert.ok(classes.has("pilot-printing")),
  });
  try {
    await import("../assets/js/pilot.js");
    assert.equal(get("pilotApp").hidden, false);
    assert.equal(get("pilotProposedTime").textContent, "۲۲.۲");
    await zones[0].fire("click");
    assert.equal(zones[0].attributes["aria-pressed"], "true");
    assert.equal(zones[1].attributes["aria-pressed"], "false");
    assert.equal(get("pilotBaseTime").textContent, "۳۲");
    get("pilotTrips").value = "3";
    await get("pilotTrips").fire("input");
    assert.equal(get("pilotProposedCost").textContent, "۱٬۰۵۰٬۰۰۰");
    const text = "zone,minutes,riders\nwest,29,100\n";
    get("pilotFile").files = [{ name: "city.csv", size: text.length, text: async () => text }];
    await get("pilotFile").fire("change");
    assert.equal(get("pilotBaseTime").textContent, "۳۲");
    await get("pilotApply").fire("click");
    assert.equal(get("pilotBaseTime").textContent, "۲۹");
    assert.match(get("pilotBriefContext").textContent, /فایل محلی/);
    await get("pilotPrint").fire("click");
    await window.fire("afterprint");
    assert.equal(classes.size, 0);
    await get("pilotSave").fire("click");
    await get("pilotReset").fire("click");
    assert.equal(get("pilotBaseTime").textContent, "۳۲");
    await actions[0].fire("click");
    get("pilotReviewNote").value = "آماده‌ی آزمایش";
    await actions[1].fire("click");
    const [stored] = records.values();
    const [version] = JSON.parse(stored);
    assert.equal(version.scenario.minutes, 29);
    assert.equal(version.events.at(-1).status, "approved");
  } finally {
    delete globalThis.document;
    delete globalThis.Option;
    delete globalThis.window;
  }
});
