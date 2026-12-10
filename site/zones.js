// Which of the program's zone settings stands for a browser (IANA) zone
// (ADR 0007). The program knows two summer-time rules; a zone not listed here
// is not covered, and the page then gives the program the browser's offset.
// tests/zone_test.mjs checks every entry against the browser's own zone data.

const EU = "eu";
const US = "us";
const NONE = "none";

const ZONES = {
  "Europe/London": [0, EU],
  "Europe/Dublin": [0, EU],
  "Europe/Lisbon": [0, EU],
  "Europe/Paris": [3600, EU],
  "Europe/Berlin": [3600, EU],
  "Europe/Madrid": [3600, EU],
  "Europe/Rome": [3600, EU],
  "Europe/Amsterdam": [3600, EU],
  "Europe/Oslo": [3600, EU],
  "Europe/Athens": [7200, EU],
  "Europe/Helsinki": [7200, EU],
  "America/New_York": [-18000, US],
  "America/Chicago": [-21600, US],
  "America/Denver": [-25200, US],
  "America/Los_Angeles": [-28800, US],
  "America/Phoenix": [-25200, NONE],
  "Atlantic/Reykjavik": [0, NONE],
  "Asia/Kolkata": [19800, NONE],
  "Asia/Tokyo": [32400, NONE],
  "UTC": [0, NONE],
};

/** [standardSeconds, rule] for the zone, or null if the program does not cover it. */
export function zoneSetting(zone) {
  return Object.hasOwn(ZONES, zone) ? ZONES[zone] : null;
}

export const COVERED_ZONES = Object.keys(ZONES);
