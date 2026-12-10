// The program's own local-time offsets, against the browser's zone data, for every
// zone the page lets the program handle (ADR 0007):
//   tools/build_site.sh && node tests/zone_test.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const load = (f) => import(pathToFileURL(path.join(dist, f)).href);
const { loadEngine } = await load("engine.js");
const { offsetAt } = await load("tz.js");
const { COVERED_ZONES, zoneSetting } = await load("zones.js");

const files = JSON.parse(await readFile(path.join(dist, "py", "files.json"), "utf8"));
const engine = await loadEngine({
  mjsUrl: pathToFileURL(path.join(dist, "vendor", "micropython.mjs")).href,
  wasmUrl: path.join(dist, "vendor", "micropython.wasm"),
  files,
  readText: (p) => readFile(path.join(dist, "py", p), "utf8"),
});

const J2000_DAYS_FROM_1970 = 10957;
const DAY_MS = 86400000;
const YEARS = 15; // 2026 to 2040
const days = (y, m, d) => Date.UTC(y, m - 1, d) / DAY_MS - J2000_DAYS_FROM_1970;

// Instants: every day at noon, and every half hour through the weeks that hold the
// clock changes (March, April, October, November), so the switch minute is checked.
const instants = []; // seconds since 2000-01-01
for (let y = 2026; y < 2026 + YEARS; y++) {
  for (let d = days(y, 1, 1); d < days(y + 1, 1, 1); d++) instants.push(d * 86400 + 43200);
  for (const [m1, d1, m2, d2] of [[3, 20, 4, 3], [10, 20, 11, 10]]) {
    for (let t = days(y, m1, d1) * 86400; t < days(y, m2, d2) * 86400; t += 1800) instants.push(t);
  }
}
const unique = [...new Set(instants)].sort((a, b) => a - b);

// One program run per distinct setting, shared by the zones that use it.
const cache = new Map();
function programOffsets([standard, rule]) {
  const key = `${standard}/${rule}`;
  if (!cache.has(key)) {
    const out = engine.zoneOffsets(standard, rule, unique);
    cache.set(key, out);
  }
  return cache.get(key);
}

let checked = 0;
for (const zone of COVERED_ZONES) {
  const got = programOffsets(zoneSetting(zone));
  for (let i = 0; i < unique.length; i++) {
    const ms = (unique[i] + J2000_DAYS_FROM_1970 * 86400) * 1000;
    assert.equal(got[i], offsetAt(ms, zone), `${zone} at ${new Date(ms).toISOString()}`);
    checked++;
  }
}
assert.ok(checked > 100000, `${checked}`);
console.log(`zone test passed (${COVERED_ZONES.length} zones, ${checked} instants)`);
