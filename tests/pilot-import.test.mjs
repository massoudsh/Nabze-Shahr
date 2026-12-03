import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_IMPORT_BYTES, parsePilotImport, previewPilotImport } from "../assets/js/pilot-import.js";

const mapping = { zone: "zone", minutes: "minutes", riders: "riders" };

test("pilot CSV and GeoJSON templates yield the same three valid rows", () => {
  const previews = ["csv", "geojson"].map((ext) => {
    const name = `pilot-template.${ext}`;
    return previewPilotImport(parsePilotImport(name, readFileSync(new URL(`../assets/data/${name}`, import.meta.url), "utf8")), mapping);
  });
  assert.deepEqual(previews[0], previews[1]);
  assert.equal(Object.keys(previews[0].baselines).length, 3);
  assert.deepEqual(previews[0].rejected, []);
});

test("import maps renamed columns, handles quoted CSV, and rejects invalid rows", () => {
  const data = parsePilotImport("city.csv", '﻿id,time,count,note\r\nwest,۳۰,٢٦٠,"a, b\n""quoted"""\r\nwest,32,280,x\r\neast,,2,x\r\nother,32,280,x\r\ncenter,33');
  assert.equal(previewPilotImport(data, mapping), null);
  assert.equal(previewPilotImport(data, { zone: "id", minutes: "time", riders: "time" }), null);
  assert.deepEqual(previewPilotImport(data, { zone: "id", minutes: "time", riders: "count" }), {
    baselines: { west: { minutes: 30, riders: 260 } },
    rejected: [{ row: 2, reason: "duplicate" }, { row: 3, reason: "values" }, { row: 4, reason: "zone" }, { row: 5, reason: "columns" }],
  });
});

test("import rejects malformed or oversized datasets", () => {
  for (const [file, text] of [["a.csv", 'zone,minutes,riders\n"west,30,260'], ["a.csv", "zone,zone,riders\nwest,30,260"], ["a.json", "[]"], ["a.tsv", "zone"], ["a.csv", "x".repeat(MAX_IMPORT_BYTES + 1)]]) {
    assert.throws(() => parsePilotImport(file, text));
  }
});
