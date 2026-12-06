// Tests for playback (no browser; the engine tests need a built site):
//   tools/build_site.sh && node tests/playback_test.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const load = (f) => import(pathToFileURL(path.join(dist, f)).href);
const { UNITS, MIN_MS, MAX_MS, MAX_FRAME_SECONDS, advance, step, clampMs, prefersReducedMotion } = await load("playback.js");
const { loadEngine } = await load("engine.js");
const { fromMs, localFields, offsetAt } = await load("tz.js");

const unit = (id) => UNITS.find((u) => u.id === id);
const T0 = Date.UTC(2026, 5, 1, 12, 0, 0);

// 1. One second of playback moves the instant by the stated amount.
for (const [id, seconds] of [["hour", 3600], ["day", 86400], ["tenDays", 864000]]) {
  const frame = 0.05; // under the cap
  let ms = T0;
  for (let i = 0; i < 20; i++) ms = advance(ms, frame, unit(id)).ms; // 20 * 0.05 = 1 s
  assert.ok(Math.abs(ms - T0 - seconds * 1000) < 1, `${id}: moved ${(ms - T0) / 1000} s`);
}

// 2. A long stall counts as one capped frame.
assert.equal(advance(T0, 30, unit("day")).ms - T0, MAX_FRAME_SECONDS * 86400 * 1000);
assert.equal(advance(T0, -5, unit("day")).ms, T0, "negative time does nothing");

// 3. Both ends of the range clamp, and say so.
assert.equal(clampMs(MIN_MS - 1), MIN_MS);
assert.equal(clampMs(MAX_MS + 1), MAX_MS);
const end = advance(MAX_MS - 1000, 0.1, unit("tenDays"));
assert.equal(end.ms, MAX_MS);
assert.equal(end.atLimit, true);
assert.equal(advance(T0, 0.05, unit("hour")).atLimit, false);

// 4. Stepping back then forward returns the same instant.
for (const u of UNITS) assert.equal(step(step(T0, u, -1), u, 1), T0);
assert.equal(step(MAX_MS, unit("day"), 1), MAX_MS);

// 5. Reduced motion is read safely.
assert.equal(prefersReducedMotion(undefined), false);
assert.equal(prefersReducedMotion({}), false);
assert.equal(prefersReducedMotion({ matchMedia: () => ({ matches: true }) }), true);

// 6. Daylight saving: across London's autumn change (2026-10-25, 02:00 BST back
//    to 01:00 GMT) the instant rises every frame while the wall clock shows the
//    01:00 hour twice. Driving playback from the fields would get stuck here.
{
  let ms = Date.UTC(2026, 9, 25, 0, 0, 0); // 01:00 BST
  const seen = ["1:00"]; // the starting instant is 01:00 BST
  let last = ms;
  for (let i = 0; i < 480; i++) {
    const next = advance(ms, 0.05, unit("hour")).ms; // 3 minutes of clock time a frame
    assert.ok(next > last, "instant increases every frame");
    last = next;
    ms = next;
    const f = localFields(ms, "Europe/London");
    seen.push(`${f.hour}:${String(f.minute).padStart(2, "0")}`);
  }
  const ones = seen.filter((s) => s.startsWith("1:")).length;
  assert.equal(ones, 40, `the 01:00 hour shows for 40 frames (twice), saw ${ones}`);
  assert.equal(offsetAt(Date.UTC(2026, 9, 25, 0, 30), "Europe/London"), 3600);
  assert.equal(offsetAt(Date.UTC(2026, 9, 25, 1, 30), "Europe/London"), 0);
}

// 7. With the real core: a year at 60 frames a second at 10 days a second.
const files = JSON.parse(await readFile(path.join(dist, "py", "files.json"), "utf8"));
const engine = await loadEngine({
  mjsUrl: pathToFileURL(path.join(dist, "vendor", "micropython.mjs")).href,
  wasmUrl: path.join(dist, "vendor", "micropython.wasm"),
  files,
  readText: (p) => readFile(path.join(dist, "py", p), "utf8"),
});
const stateAt = (ms, zone = "Europe/London", lat = 51.48, lon = 0) => {
  const t = fromMs(ms, offsetAt(ms, zone));
  return engine.state(t.day, t.sec, lat, lon, t.offset);
};
{
  const start = Date.UTC(2026, 0, 1);
  let ms = start;
  let frames = 0;
  let cycles = 0;
  let prev = stateAt(ms).phase_angle;
  while (ms < start + 365 * 86400000) {
    ms = advance(ms, 1 / 60, unit("tenDays")).ms;
    frames++;
    if (frames % 4 === 0) { // every 4th frame keeps the test quick; 10 days is far below a cycle
      const a = stateAt(ms).phase_angle;
      if (a < prev - 180) cycles++; // the angle wrapped past 360
      prev = a;
    }
  }
  assert.ok(cycles === 12 || cycles === 13, `${cycles} lunar cycles in a year`);
  assert.ok(frames >= 2000 && frames <= 2300, `${frames} frames`);
}

// 8. The hand turns once a day; the marks drift the right way through the seasons.
{
  const day = Date.UTC(2026, 5, 1);
  const hands = [0, 6, 12, 18, 24].map((h) => stateAt(day + h * 3600000, "UTC").hand);
  assert.deepEqual(hands.map((a) => Math.round(a)), [180, 270, 0, 90, 180].map((a) => a % 360));
}
{
  const hourOf = (a) => ((a / 360) * 24 + 12) % 24;
  const sunrise = (y, m, d) => hourOf(stateAt(Date.UTC(y, m, d, 12), "UTC").sunrise);
  assert.ok(sunrise(2026, 11, 21) > sunrise(2026, 11, 1), "sunrise gets later into December");
  assert.ok(sunrise(2026, 11, 21) > sunrise(2026, 5, 21) + 3, "December sunrise is much later than June");
  assert.ok(sunrise(2026, 5, 21) < sunrise(2026, 4, 21), "sunrise gets earlier toward June");
}

console.log("playback test passed");
