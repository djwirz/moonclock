// How motor angles turn the 3D model's parts.
//   node tests/model_test.mjs
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { partRotation, MOTOR_PARTS, EXPLODE, moonLight } = await import(
  pathToFileURL(path.join(root, "site", "model-pose.js")).href);

// A turn about +y takes the dial's top (+z) toward +x, the viewer's right.
const tip = (r) => ({ x: Math.sin(r), z: Math.cos(r) });
for (const [motor, rest, x, z] of [[0, 0, 0, 1], [90, 0, 1, 0], [180, 0, 0, -1],
  [270, 270, -1, 0], [90, 270, 1, 0], [90, 90, 1, 0]]) {
  const { axis, radians } = partRotation("hand", motor, rest);
  assert.equal(axis, "y");
  // The part starts at its rest angle and ends pointing at the motor's angle.
  const end = tip(radians + (rest * Math.PI) / 180);
  assert.ok(Math.abs(end.x - x) < 1e-9 && Math.abs(end.z - z) < 1e-9, `${motor} from ${rest}`);
}
assert.equal(partRotation("shade", 90).axis, "z");
assert.ok(Math.abs(partRotation("shade", 90).radians - Math.PI / 2) < 1e-12);

const parts = ["case", "dial", "globe", "hand", "led", "shade", "shaft", "sunrise_mark", "sunset_mark"];
assert.deepEqual(Object.keys(EXPLODE).sort(), parts);
for (const part of Object.values(MOTOR_PARTS)) assert.ok(parts.includes(part), part);

// The picture's glow rises with the LED and with the lit share of the moon, and is never negative.
let last = -1;
for (let d = 0; d <= 1.0001; d += 0.1) {
  const now = moonLight(d, 0.5);
  assert.ok(now >= last, "glow rises with duty");
  last = now;
}
last = -1;
for (let l = 0; l <= 1.0001; l += 0.1) {
  const now = moonLight(0.8, l);
  assert.ok(now >= last, "glow rises with the lit share");
  last = now;
}
assert.equal(moonLight(0, 1), 0);
assert.ok(moonLight(1, 0) > 0 && moonLight(1, 1) <= 1);
assert.equal(moonLight(5, 5), 1);
assert.equal(moonLight(-1, -1), 0);

console.log("model test passed");
