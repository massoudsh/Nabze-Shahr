import test from "node:test";
import assert from "node:assert/strict";
import { calculatePilot } from "../assets/js/pilot-model.js";

test("pilot compares a zone to its own baseline and calculates the trip cost", () => {
  assert.deepEqual(calculatePilot("center", 2), {
    zone: "center", trips: 2, minutes: 24, riders: 380, saving: 0.9,
    proposed: 22.2, change: -1.8, cost: 700_000,
  });
  assert.equal(calculatePilot("west", 0).change, 0);
  assert.equal(calculatePilot("east", 2).change, -2);
});

test("pilot bounds the model and accepts a validated replacement baseline", () => {
  assert.equal(calculatePilot("west", 6, { minutes: 6, riders: 120 }).proposed, 5);
  for (const [zone, trips] of [["toString", 2], ["west", 7], ["west", 2.5]]) {
    assert.equal(calculatePilot(zone, trips), null);
  }
  assert.equal(calculatePilot("west", 2, { minutes: 0, riders: 10 }), null);
});
