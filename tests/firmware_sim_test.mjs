// The clock's program as the page runs it: the built site's engine, the real
// core and firmware under MicroPython, and the model's rotations.
//   tools/build_site.sh && node tests/firmware_sim_test.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const load = (f) => import(pathToFileURL(path.join(dist, f)).href);
const { loadEngine } = await load("engine.js");
const { zonedToCore } = await load("tz.js");
const { shade } = await load("moon.js");
const { partRotation } = await load("model-pose.js");

const files = JSON.parse(await readFile(path.join(dist, "py", "files.json"), "utf8"));
const engine = await loadEngine({
  mjsUrl: pathToFileURL(path.join(dist, "vendor", "micropython.mjs")).href,
  wasmUrl: path.join(dist, "vendor", "micropython.wasm"),
  files,
  readText: (p) => readFile(path.join(dist, "py", p), "utf8"),
});

function settle(t) {
  engine.setZone(t.offset, "none"); // this test is about motors; zones have their own test
  let report;
  for (let i = 0; i < 40; i++) report = engine.tick(t.day, t.sec, 1000);
  assert.equal(report.phase, "running", "homing finished");
  assert.ok(Object.values(report.motors).every((m) => m.state === "there"), "motors arrive");
  return report;
}
const near = (a, b, tol = 0.1) => Math.abs(((a - b + 540) % 360) - 180) <= tol;

engine.power(true);
let compared = 0;
for (const [lat, zone] of [[51.48, "Europe/London"], [-33.87, "Australia/Sydney"]]) {
  engine.configure(lat, lat > 0 ? 0 : 151.21);
  for (const day of [9, 13, 17, 21, 24, 28, 31]) { // through a lunar month
    const t = zonedToCore(2026, 12, day, 12, 0, zone);
    const report = settle(t);
    const state = engine.state(t.day, t.sec, lat, lat > 0 ? 0 : 151.21, t.offset);

    // Hand and marks sit where the front view's dial puts them.
    assert.ok(near(report.angles.hand, state.hand));
    assert.ok(near(report.angles.sunrise, state.sunrise));
    assert.ok(near(report.angles.sunset, state.sunset));

    // The model's shade lights the same side as the front view's moon. The shade
    // is drawn covering the viewer's side, CAD (0, -1, 0); turned about +z it
    // points (sin a, -cos a, 0), which on screen is x = sin a, toward = cos a.
    const a = partRotation("shade", report.angles.shade).radians;
    for (let x = -0.9; x < 1; x += 0.2) {
      const z = Math.sqrt(1 - x * x);
      const side = x * Math.sin(a) + z * Math.cos(a);
      const front = shade(x * (lat < 0 ? -1 : 1), z, state.phase_angle, 0);
      if (Math.abs(side) > 0.01) {
        assert.equal(side < 0, front === 1, `lat ${lat} day ${day} x ${x.toFixed(1)}`);
        compared++;
      }
    }
  }
}
assert.ok(compared > 100, `${compared}`);


// A power cut, with the parts knocked while it is off: the program finds home again
// and the parts end where the dial says.
{
  engine.configure(51.48, 0);
  const t = zonedToCore(2026, 12, 21, 12, 0, "Europe/London");
  const before = settle(t);
  engine.power(false);
  engine.setZone(t.offset, "none");
  const off = engine.tick(t.day, t.sec, 1000);
  assert.equal(off.powered, false);
  assert.equal(off.motors, undefined);
  for (const [name, count] of [["shade", 900], ["hand", -1100], ["sunrise", 400], ["sunset", -700]]) engine.fault("knock", name, count);
  engine.power(true);
  engine.setZone(t.offset, "none");
  const start = engine.tick(t.day, t.sec, 0);
  assert.equal(start.phase, "homing");
  assert.ok(Object.values(start.motors).every((m) => m.believed === null));
  const after = settle(t);
  for (const name of Object.keys(after.angles)) assert.ok(near(after.angles[name], before.angles[name]), name);
  // Lost steps are found at the next pass of the sensor.
  engine.fault("lose", "hand", 50);
  const next = zonedToCore(2026, 12, 21, 13, 0, "Europe/London");
  const found = settle(next);
  assert.equal(found.motors.hand.slips, 1);
  assert.ok(near(found.angles.hand, found.motors.hand.target));
}

// The light: a dark room gives the floor, a bright one full, and the motors do not care.
{
  const t = zonedToCore(2026, 12, 21, 12, 0, "Europe/London");
  engine.setZone(t.offset, "none");
  engine.room(0);
  let dark;
  for (let i = 0; i < 40; i++) dark = engine.tick(t.day, t.sec, 1000);
  engine.room(1000);
  let bright;
  for (let i = 0; i < 40; i++) bright = engine.tick(t.day, t.sec, 1000);
  assert.ok(Math.abs(dark.duty - 0.15) < 1e-6, `${dark.duty}`);
  assert.ok(Math.abs(bright.duty - 1) < 1e-6, `${bright.duty}`);
  assert.equal(dark.light.reading, 0);
  assert.equal(bright.light.reading, 1023);
  for (const name of Object.keys(dark.angles)) assert.equal(dark.angles[name], bright.angles[name], name);
  // A power cut puts the LED out.
  engine.power(false);
  assert.equal(engine.tick(t.day, t.sec, 1000).duty, 0);
  engine.power(true);
  engine.room(100);
}
console.log("firmware sim test passed");
