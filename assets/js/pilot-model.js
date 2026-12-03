export const MODEL_VERSION = 1;
export const MAX_TRIPS = 6;
export const TRIP_COST = 350_000;

export const ZONES = Object.freeze({
  west: Object.freeze({ name: "غرب", minutes: 32, riders: 240, saving: 1.2 }),
  center: Object.freeze({ name: "مرکز", minutes: 24, riders: 380, saving: 0.9 }),
  east: Object.freeze({ name: "شرق", minutes: 28, riders: 310, saving: 1.0 }),
});

export function validBaseline(minutes, riders) {
  return Number.isInteger(minutes) && minutes >= 5 && minutes <= 180 &&
    Number.isInteger(riders) && riders >= 0 && riders <= 100_000;
}

export function calculatePilot(zone, trips, baseline = ZONES[zone]) {
  if (!Object.hasOwn(ZONES, zone) || !Number.isInteger(trips) || trips < 0 || trips > MAX_TRIPS ||
      !baseline || !validBaseline(baseline.minutes, baseline.riders)) return null;

  const { minutes, riders } = baseline;
  const { saving } = ZONES[zone];
  const proposed = Math.max(5, Math.round((minutes - trips * saving) * 10) / 10);
  return {
    zone, trips, minutes, riders, saving, proposed,
    change: Math.round((proposed - minutes) * 10) / 10,
    cost: trips * TRIP_COST,
  };
}
