// End to end without a browser: the built site's own engine loads the pinned
// MicroPython wasm and the real core, then checks known states.
//   tools/build_site.sh && node tests/site_smoke.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const { loadEngine } = await import(pathToFileURL(path.join(dist, "engine.js")));
const { zonedToCore } = await import(pathToFileURL(path.join(dist, "tz.js")));

const files = JSON.parse(await readFile(path.join(dist, "py", "files.json"), "utf8"));
const engine = await loadEngine({
  mjsUrl: pathToFileURL(path.join(dist, "vendor", "micropython.mjs")).href,
  wasmUrl: path.join(dist, "vendor", "micropython.wasm"),
  files,
  readText: (p) => readFile(path.join(dist, "py", p), "utf8"),
});

const hours = (angle) => ((angle / 360) * 24 + 12) % 24; // dial angle to clock hour

// Greenwich, 2026-12-06 noon: USNO gives sunrise 07:50, sunset 15:52, 6% lit.
{
  const t = zonedToCore(2026, 12, 6, 12, 0, "Europe/London");
  const s = engine.state(t.day, t.sec, 51.48, 0.0, t.offset);
  assert.equal(s.kind, "normal");
  assert.ok(Math.abs(s.hand) < 1e-6, "noon hand at the top");
  assert.ok(Math.abs(hours(s.sunrise) - 7.833) < 0.03, `sunrise ${hours(s.sunrise)}`);
  assert.ok(Math.abs(hours(s.sunset) - 15.867) < 0.03, `sunset ${hours(s.sunset)}`);
  assert.ok(Math.abs(s.lit - 0.06) < 0.01, `lit ${s.lit}`);
}

// Summer time shifts the hand and both marks together.
{
  const t = zonedToCore(2026, 7, 1, 12, 0, "Europe/London");
  const s = engine.state(t.day, t.sec, 51.48, 0.0, t.offset);
  assert.ok(Math.abs(s.hand) < 1e-6);
  assert.ok(Math.abs(hours(s.sunrise) - 4.8) < 0.1, `sunrise ${hours(s.sunrise)}`); // about 04:49 BST
}

// Polar night in Tromso: no marks, and nothing breaks.
{
  const t = zonedToCore(2026, 12, 21, 12, 0, "Europe/Oslo");
  const s = engine.state(t.day, t.sec, 69.65, 18.96, t.offset);
  assert.equal(s.kind, "polar_night");
  assert.equal(s.sunrise, null);
  assert.equal(s.sunset, null);
}

// Midnight sun.
{
  const t = zonedToCore(2026, 6, 21, 12, 0, "Europe/Oslo");
  assert.equal(engine.state(t.day, t.sec, 69.65, 18.96, t.offset).kind, "polar_day");
}

// The time travel controls are in the page and the script that drives them is shipped.
{
  const html = await readFile(path.join(dist, "index.html"), "utf8");
  for (const id of ["play", "speed", "back", "forward", "tod", "travel-note", "motion-note"]) {
    assert.ok(html.includes(`id="${id}"`), `index.html has #${id}`);
  }
  await readFile(path.join(dist, "playback.js"), "utf8");
}

// The 3D model page ships with everything it loads.
for (const f of ["model.html", "model.js", "model-pose.js", "zones.js", "variants.json", "model-small.glb", "model-sunk.glb", "model.glb", "model.step",
  "vendor/three/build/three.module.js", "vendor/three/build/three.core.js",
  "vendor/three/examples/jsm/loaders/GLTFLoader.js", "vendor/three/examples/jsm/controls/OrbitControls.js",
  "vendor/three/examples/jsm/utils/BufferGeometryUtils.js", "vendor/three/examples/jsm/utils/SkeletonUtils.js"]) {
  assert.ok((await readFile(path.join(dist, f))).length > 0, f);
}

console.log("site smoke test passed");
