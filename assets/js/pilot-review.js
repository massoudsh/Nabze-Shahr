import { calculatePilot, MODEL_VERSION } from "./pilot-model.js";

export const MAX_VERSIONS = 20;
const transitions = { draft: ["submitted"], submitted: ["approved", "returned"], returned: ["submitted"], approved: [] };
const validTime = (time) => typeof time === "string" && Number.isFinite(Date.parse(time));
export const reviewStatus = (version) => version.events.at(-1)?.status ?? "draft";
export const allowedReviewActions = (version) => transitions[reviewStatus(version)];

export function saveVersion(versions, scenario, at) {
  const result = calculatePilot(scenario.zone, scenario.trips, scenario);
  if (!result || versions.length >= MAX_VERSIONS || !validTime(at)) return null;
  return [...versions, { number: versions.length + 1, model: MODEL_VERSION, at,
    scenario: { ...result, imported: scenario.imported === true }, events: [] }];
}

export function changeReview(versions, number, status, note, at) {
  const version = versions[number - 1];
  const text = note.trim();
  if (!version || !allowedReviewActions(version).includes(status) || !validTime(at) ||
      version.events.length >= 24 || text.length > 240 || (status !== "submitted" && !text)) return null;
  return versions.map((entry) => entry === version
    ? { ...entry, events: [...entry.events, { status, note: text, at }] } : entry);
}

// Rebuild persisted entries through the same rules as new entries.
export function readVersions(raw) {
  if (raw === null) return [];
  try {
    const stored = JSON.parse(raw);
    if (!Array.isArray(stored) || stored.length > MAX_VERSIONS) return null;
    let versions = [];
    for (const entry of stored) {
      if (entry.model !== MODEL_VERSION || !Array.isArray(entry.events) || entry.events.length > 24) return null;
      versions = saveVersion(versions, entry.scenario, entry.at);
      if (!versions || versions.length !== entry.number) return null;
      for (const event of entry.events) {
        versions = changeReview(versions, entry.number, event.status, event.note, event.at);
        if (!versions) return null;
      }
    }
    return versions;
  } catch {
    return null;
  }
}
