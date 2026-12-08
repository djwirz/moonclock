// The 3D model's shade must light the same side as the front view's moon.
//   node tests/model_test.mjs
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (f) => import(pathToFileURL(path.join(root, "site", f)).href);
const { shadeAngle, EXPLODE } = await load("model-pose.js");
const { shade } = await load("moon.js");

// The model draws the shade at the viewer's side: (0, -1, 0) in CAD axes
// (checked in tests/cad_test.py). Turn it about the vertical, then convert to
// the screen's axes (x right, z toward the viewer): CAD (x, y, z) is (x, z, -y).
function coveredDirection(angle) {
  const x = Math.sin(angle);
  const y = -Math.cos(angle);
  return { x, z: -y };
}

let checked = 0;
for (const mirror of [false, true]) {
  for (let psi = 0; psi < 360; psi += 15) {
    const c = coveredDirection(shadeAngle(psi, mirror));
    for (let x = -0.95; x < 1; x += 0.1) {
      const z = Math.sqrt(1 - x * x); // a point on the front of the globe
      const lit = x * c.x + z * c.z < 0; // not on the shade's half
      const front = shade(x * (mirror ? -1 : 1), z, psi, 0);
      if (front === 0 || front === 1) {
        const onEdge = Math.abs(x * c.x + z * c.z) < 1e-9;
        if (!onEdge) {
          assert.equal(lit, front === 1, `psi ${psi} mirror ${mirror} x ${x.toFixed(2)}`);
          checked++;
        }
      }
    }
  }
}
assert.ok(checked > 800, `only ${checked} points compared`);
assert.deepEqual(Object.keys(EXPLODE).sort(), ["case", "dial", "globe", "led", "shade", "shaft"]);

console.log("model test passed");
