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
  let report;
  for (let i = 0; i < 20; i++) report = engine.tick(t.day, t.sec, t.offset, 1000);
  assert.ok(Object.values(report.motors).every((m) => !m.moving), "motors arrive");
  return report;
}
const near = (a, b, tol = 0.1) => Math.abs(((a - b + 540) % 360) - 180) <= tol;

let compared = 0;
for (const [lat, zone] of [[51.48, "Europe/London"], [-33.87, "Australia/Sydney"]]) {
  engine.configure(lat, lat > 0 ? 0 : 151.21);
  for (const day of [9, 13, 17, 21, 24, 28, 31]) { // through a lunar month
    const t = zonedToCore(2026, 12, day, 12, 0, zone);
    const report = settle(t);
    const state = engine.state(t.day, t.sec, lat, lat > 0 ? 0 : 151.21, t.offset);

    // Hand and marks sit where the front view's dial puts them.
    assert.ok(near(report.motors.hand.angle, state.hand));
    assert.ok(near(report.motors.sunrise.angle, state.sunrise));
    assert.ok(near(report.motors.sunset.angle, state.sunset));

    // The model's shade lights the same side as the front view's moon. The shade
    // is drawn covering the viewer's side, CAD (0, -1, 0); turned about +z it
    // points (sin a, -cos a, 0), which on screen is x = sin a, toward = cos a.
    const a = partRotation("shade", report.motors.shade.angle).radians;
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

console.log("firmware sim test passed");
