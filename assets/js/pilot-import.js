import { validBaseline, ZONES } from "./pilot-model.js";

export const MAX_IMPORT_BYTES = 128 * 1024;
export const IMPORT_FIELDS = ["zone", "minutes", "riders"];

function csvRows(text) {
  const rows = [];
  let row = [], field = "", state = "start";
  function endField() {
    row.push(field);
    field = "";
    state = "start";
  }
  function endRow() {
    endField();
    if (row.some((cell) => cell.trim())) rows.push(row);
    row = [];
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (state === "quoted") {
      if (ch === '"' && text[i + 1] === '"') { field += ch; i++; }
      else if (ch === '"') state = "closed";
      else field += ch;
    } else if (ch === ",") endField();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else if (ch === '"' && state === "start") state = "quoted";
    else if (ch === '"' || state === "closed") throw new Error("csv");
    else { field += ch; state = "plain"; }
  }
  if (state === "quoted") throw new Error("csv");
  endRow();
  return rows;
}

const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
function geoRows(text) {
  const data = JSON.parse(text);
  if (data?.type !== "FeatureCollection" || !Array.isArray(data.features)) throw new Error("geojson");
  if (data.features.length > 500) throw new Error("shape");
  const headers = new Set();
  for (const feature of data.features) {
    if (feature?.type === "Feature" && record(feature.properties)) {
      for (const key of Object.keys(feature.properties)) {
        headers.add(key);
        if (headers.size > 32) throw new Error("shape");
      }
    }
  }
  return {
    headers: [...headers],
    rows: data.features.map((feature) => {
      if (feature?.type !== "Feature" || !record(feature.properties)) return null;
      return [...headers].map((key) => Object.hasOwn(feature.properties, key) ? feature.properties[key] : undefined);
    }),
  };
}

export function parsePilotImport(filename, content) {
  if (new TextEncoder().encode(content).length > MAX_IMPORT_BYTES) throw new Error("size");
  const text = content.replace(/^﻿/, "");
  let dataset;
  if (/\.csv$/i.test(filename)) {
    const [columns = [], ...rows] = csvRows(text);
    dataset = { headers: columns.map((cell) => cell.trim()), rows };
  } else if (/\.(geojson|json)$/i.test(filename)) dataset = geoRows(text);
  else throw new Error("type");
  if (dataset.headers.length < 3 || dataset.headers.length > 32 || dataset.headers.some((column) => !column.trim() || column.length > 80) ||
      new Set(dataset.headers).size !== dataset.headers.length || !dataset.rows.length || dataset.rows.length > 500) throw new Error("shape");
  return dataset;
}

function integer(value) {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return NaN;
  const digits = value.trim().replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15));
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
}

export function previewPilotImport(dataset, mapping) {
  const indexes = IMPORT_FIELDS.map((field) => dataset.headers.indexOf(mapping[field]));
  if (indexes.includes(-1) || new Set(indexes).size !== indexes.length) return null;
  const baselines = {};
  const rejected = [];
  dataset.rows.forEach((row, i) => {
    let reason = "columns";
    if (row?.length === dataset.headers.length) {
      const [zone, minutesText, ridersText] = indexes.map((index) => row[index]);
      const key = typeof zone === "string" ? zone.trim().toLowerCase() : "";
      const minutes = integer(minutesText), riders = integer(ridersText);
      if (!Object.hasOwn(ZONES, key)) reason = "zone";
      else if (!validBaseline(minutes, riders)) reason = "values";
      else if (Object.hasOwn(baselines, key)) reason = "duplicate";
      else { baselines[key] = { minutes, riders }; return; }
    }
    rejected.push({ row: i + 1, reason });
  });
  return { baselines, rejected };
}
