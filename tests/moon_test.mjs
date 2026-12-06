// Tests for the half-shade moon renderer (no browser, no dependencies):
//   node tests/moon_test.mjs
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { renderMoon, shade, sampleMap, glowAt, RENDERERS } = await import(
  pathToFileURL(path.join(root, "site", "moon.js")).href
);

const SIZE = 200;
const RADIUS = 0.3 * SIZE;
const flat = { width: 8, height: 4, data: new Uint8Array(32).fill(255) }; // bright, featureless

function render(params, map = flat) {
  const buf = new Uint8ClampedArray(SIZE * SIZE * 4);
  renderMoon(buf, SIZE, SIZE, { glowStrength: 0, edge: 0.001, ...params }, map);
  return buf;
}
const red = (buf, x, y) => buf[(y * SIZE + x) * 4];

// Lit area as a fraction of the disc's area, and by side. Pixels count in
// proportion to their brightness, so the anti-aliased rim is handled fairly.
function litStats(buf) {
  let lit = 0, left = 0, right = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const r = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2) / RADIUS;
      if (r > 1.03) continue;
      const level = Math.min(1, Math.max(0, (red(buf, x, y) - 3) / 252));
      lit += level;
      if (x < SIZE / 2) left += level; else right += level;
    }
  }
  const area = Math.PI * RADIUS * RADIUS;
  return { fraction: lit / area, left: left / area, right: right / area };
}

// 1. Geometry: new moon dark, full moon lit, quarters half and half.
assert.ok(litStats(render({ psi: 0 })).fraction < 0.005, "new moon is dark");
assert.ok(litStats(render({ psi: 180 })).fraction > 0.995, "full moon is lit");
{
  const q = litStats(render({ psi: 90 }));
  assert.ok(Math.abs(q.right - 0.5) < 0.02 && q.left < 0.01, "first quarter: right half lit");
  const l = litStats(render({ psi: 270 }));
  assert.ok(Math.abs(l.left - 0.5) < 0.02 && l.right < 0.01, "last quarter: left half lit");
  const south = litStats(render({ psi: 90, mirror: true }));
  assert.ok(south.left > 0.48 && south.right < 0.01, "southern view mirrors the lit side");
}

// 2. The mechanism reproduces the astronomy: lit area of the disc = (1 - cos psi) / 2.
let worst = 0;
for (let psi = 5; psi < 360; psi += 10) {
  const expected = (1 - Math.cos((psi * Math.PI) / 180)) / 2;
  const got = litStats(render({ psi })).fraction;
  worst = Math.max(worst, Math.abs(got - expected));
  assert.ok(Math.abs(got - expected) < 0.02, `psi ${psi}: expected ${expected.toFixed(3)}, got ${got.toFixed(3)}`);
}

// 3. The terminator is a great circle. From x*sin(psi) = z*cos(psi) with
//    z = sqrt(1 - x^2) it crosses the equator at x = cos(psi): for a
//    gibbous moon (psi 120) that is half a radius left of centre, with the
//    lit side to its right. Away from the equator it is an ellipse, so its
//    x shrinks by sqrt(1 - y^2).
{
  const psi = 120;
  const xEq = Math.cos((psi * Math.PI) / 180);
  const buf = render({ psi });
  const mid = SIZE / 2;
  const px = Math.round(mid + xEq * RADIUS);
  assert.ok(red(buf, px + 5, mid) > 200, "lit just right of the terminator");
  assert.ok(red(buf, px - 5, mid) < 60, "dark just left of it");
  const y = Math.round(mid - 0.8 * RADIUS);
  const px2 = Math.round(mid + xEq * Math.sqrt(1 - 0.8 * 0.8) * RADIUS);
  assert.ok(red(buf, px2 + 4, y) > 150 && red(buf, px2 - 4, y) < 90, "terminator curves as an ellipse");
}

// 4. Wall glow: falls off with distance, is stronger when more of the moon is lit.
{
  const glowAt = (psi, dxMoonRadii) => {
    const buf = new Uint8ClampedArray(SIZE * SIZE * 4);
    renderMoon(buf, SIZE, SIZE, { psi, glowStrength: 0.6 }, flat);
    return buf[(SIZE / 2 * SIZE + Math.round(SIZE / 2 + dxMoonRadii * RADIUS)) * 4];
  };
  assert.ok(glowAt(180, 1.2) > glowAt(180, 1.6), "glow falls with distance");
  assert.ok(glowAt(180, 1.2) > glowAt(60, 1.2), "full moon throws more light than a crescent");
  assert.ok(glowAt(0, 1.2) < 12, "new moon throws almost none by default");
}

// 4b. glowAt is the same light the renderer paints (inside the faded margin), and
//     the render can put the moon anywhere in a taller picture.
{
  const moon = { cx: SIZE / 2, cy: SIZE / 2, radius: RADIUS };
  assert.equal(glowAt(SIZE / 2, SIZE / 2, moon, { psi: 180 }), 0, "no wall light on the globe itself");
  assert.ok(glowAt(SIZE / 2 + 1.5 * RADIUS, SIZE / 2, moon, { psi: 180 }) > glowAt(SIZE / 2 + 2.5 * RADIUS, SIZE / 2, moon, { psi: 180 }));
  // Lit side gets more: waxing lights the right, mirror swaps it.
  const right = glowAt(SIZE / 2 + 1.4 * RADIUS, SIZE / 2, moon, { psi: 90 });
  const left = glowAt(SIZE / 2 - 1.4 * RADIUS, SIZE / 2, moon, { psi: 90 });
  assert.ok(right > left, "waxing moon throws more light to the right");
  assert.ok(glowAt(SIZE / 2 - 1.4 * RADIUS, SIZE / 2, moon, { psi: 90, mirror: true }) > glowAt(SIZE / 2 + 1.4 * RADIUS, SIZE / 2, moon, { psi: 90, mirror: true }));
  const W = 120, H = 300, buf = new Uint8ClampedArray(W * H * 4);
  renderMoon(buf, W, H, { psi: 180, cx: 60, cy: 70, radius: 36, glowStrength: 0.6 }, flat);
  const at = (x, y) => buf[(y * W + x) * 4];
  assert.ok(at(60, 70) > 200, "moon is drawn where asked");
  assert.ok(at(60, 250) < 12, "far below the moon the wall is dark");
  assert.ok(at(0, 70) < 12 && at(W - 1, 70) < 12 && at(60, 0) < 12, "glow has faded to black at the picture's edges");
}

// 5. New-moon glow is a setting, off by default and visible when on.
{
  const dark = litStats(render({ psi: 0, newMoonGlow: 0 })).fraction;
  const faint = render({ psi: 0, newMoonGlow: 0.3 });
  assert.ok(dark < 0.005);
  assert.ok(red(faint, SIZE / 2, SIZE / 2) > red(render({ psi: 0 }), SIZE / 2, SIZE / 2) + 10);
}

// 6. Surface markings: a dark patch in the map shows up dimmer on the lit moon,
//    and stays at the same place on the globe while the phase changes.
{
  const w = 16, h = 8;
  const data = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < h; y++) for (let x = w / 2 - 2; x < w / 2 + 2; x++) data[y * w + x] = 60; // dark band at lon 0
  const map = { width: w, height: h, data };
  const buf = render({ psi: 180 }, map);
  const centre = red(buf, SIZE / 2, SIZE / 2);
  const side = red(buf, SIZE / 2 + Math.round(0.8 * RADIUS), SIZE / 2);
  assert.ok(centre < side - 40, `dark patch at centre (${centre}) dimmer than bright side (${side})`);
  const gibbous = render({ psi: 120 }, map);
  assert.ok(red(gibbous, SIZE / 2, SIZE / 2) < 200, "the patch is still there at another phase");
}

// 7. Map sampling wraps in longitude and has the right orientation.
{
  const map = { width: 4, height: 2, data: new Uint8Array([0, 64, 128, 255, 0, 64, 128, 255]) };
  assert.ok(Math.abs(sampleMap(map, 0, 0) - sampleMap(map, 2 * Math.PI, 0)) < 1e-9, "wraps in longitude");
  assert.ok(sampleMap(map, Math.PI / 2, 0) > sampleMap(map, -Math.PI / 2, 0), "east is to the right");
}

// 8. shade is a clean step when the edge is zero and soft when it is not.
assert.equal(shade(0.5, 0.5, 90, 0), 1);
assert.equal(shade(-0.5, 0.5, 90, 0), 0);
{
  const soft = shade(0.01, 0.9, 90, 0.1);
  assert.ok(soft > 0.4 && soft < 0.7, `soft edge near the terminator (${soft})`);
}

// 9. The registry says what each renderer models and idealises.
for (const r of RENDERERS) {
  assert.ok(r.id && r.mechanism && r.idealises && typeof r.render === "function");
}

console.log(`moon tests passed (lit area worst error ${worst.toFixed(4)})`);
