import test from "node:test";
import assert from "node:assert/strict";
import { calculatePilot } from "../assets/js/pilot-model.js";
import { allowedReviewActions, changeReview, MAX_VERSIONS, readVersions, reviewStatus, saveVersion } from "../assets/js/pilot-review.js";

const at = "2026-12-03T08:00:00Z";

test("review captures independent snapshots and enforces the review workflow", () => {
  const scenario = calculatePilot("west", 2, { minutes: 30, riders: 200 });
  const first = saveVersion([], { ...scenario, imported: true }, at);
  assert.equal(first[0].scenario.minutes, 30);
  assert.equal(first[0].scenario.imported, true);
  assert.deepEqual(allowedReviewActions(first[0]), ["submitted"]);
  assert.equal(changeReview(first, 1, "approved", "Looks good", at), null);
  const submitted = changeReview(first, 1, "submitted", "", at);
  assert.equal(changeReview(submitted, 1, "returned", " ", at), null);
  const returned = changeReview(submitted, 1, "returned", "Check staffing", at);
  const resubmitted = changeReview(returned, 1, "submitted", "Staffing confirmed", at);
  const approved = changeReview(resubmitted, 1, "approved", "Ready for a trial", at);
  const second = saveVersion(approved, calculatePilot("east", 3), at);
  assert.equal(second[0].scenario.zone, "west");
  assert.equal(second[1].scenario.zone, "east");
  assert.equal(reviewStatus(second[0]), "approved");
  assert.equal(reviewStatus(first[0]), "draft");
  assert.equal(changeReview(second, 1, "returned", "Too late", at), null);
  assert.deepEqual(readVersions(JSON.stringify(second)), second);
});

test("version storage rejects invalid history and is bounded", () => {
  assert.deepEqual(readVersions(null), []);
  assert.equal(readVersions("not json"), null);
  assert.equal(readVersions('[{"number":2}]'), null);
  const scenario = calculatePilot("west", 2);
  let versions = [];
  for (let i = 0; i < MAX_VERSIONS; i++) versions = saveVersion(versions, scenario, at);
  assert.equal(saveVersion(versions, scenario, at), null);
  versions[0].events.push({ status: "approved", note: "Skip review", at });
  assert.equal(readVersions(JSON.stringify(versions)), null);
});
