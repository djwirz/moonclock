// Tests for the dial geometry and the scene layout (no browser):
//   node tests/dial_test.mjs
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (f) => import(pathToFileURL(path.join(root, "site", f)).href);
const { dialGeometry, angleOfHour, DIAL_RENDERERS } = await load("dial.js");
const { layout, LAYOUT_DEFAULTS } = await load("scene.js");
const { glowAt } = await load("moon.js");

const CX = 100, CY = 100, R = 50;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const state = (over) => ({ hand: 0, kind: "normal", sunrise: -60, sunset: 60, ...over });

// 1. Orientation: noon at the top, midnight at the bottom, 06:00 left, 18:00 right.
assert.equal(angleOfHour(12), 0);
assert.equal(angleOfHour(18), 90);
assert.equal(angleOfHour(6), -90);
for (const [hand, label, x, y] of [
  [0, "noon", CX, CY - R + 22],
  [180, "midnight", CX, CY + R - 22],
  [-90, "06:00", CX - R + 22, CY],
  [90, "18:00", CX + R - 22, CY],
]) {
  const h = dialGeometry(state({ hand }), CX, CY, R).hand;
  assert.ok(near(h.x2, x) && near(h.y2, y), `${label}: hand tip at (${h.x2.toFixed(2)}, ${h.y2.toFixed(2)})`);
  assert.ok(near(h.x1, CX) && near(h.y1, CY), "hand starts at the hub");
}

// 2. Sunrise on the left half, sunset on the right, from clock_state-style angles.
{
  const g = dialGeometry(state({ sunrise: -62.5, sunset: 57.0 }), CX, CY, R);
  const rise = g.marks.find((m) => m.kind === "sunrise");
  const set = g.marks.find((m) => m.kind === "sunset");
  assert.ok(rise.x < CX && set.x > CX, "sunrise left, sunset right");
  assert.ok(near(Math.hypot(rise.x - CX, rise.y - CY), R) && near(Math.hypot(set.x - CX, set.y - CY), R), "marks sit on the rim");
  // Summer: longer days push both marks outward (toward midnight, at the bottom).
  const summer = dialGeometry(state({ sunrise: -110, sunset: 108 }), CX, CY, R);
  const sr = summer.marks.find((m) => m.kind === "sunrise");
  assert.ok(sr.y > rise.y, "a longer day moves sunrise toward the bottom of the dial");
}

// 3. The same angle shift moves hand and marks together (as a zone offset does).
{
  const a = dialGeometry(state({ hand: 0, sunrise: -60, sunset: 60 }), CX, CY, R);
  const b = dialGeometry(state({ hand: 15, sunrise: -45, sunset: 75 }), CX, CY, R);
  const turn = (p, q) => Math.atan2(q.x - CX, CY - q.y) - Math.atan2(p.x - CX, CY - p.y);
  const dHand = turn({ x: a.hand.x2, y: a.hand.y2 }, { x: b.hand.x2, y: b.hand.y2 });
  const dMark = turn(a.marks[0], b.marks[0]);
  assert.ok(near(dHand, dMark, 1e-9) && near(dHand, (15 * Math.PI) / 180, 1e-9), "hand and marks turn together");
}

// 4. Polar days and nights: no marks, a note, nothing breaks.
for (const [kind, note] of [["polar_night", "sun does not rise"], ["polar_day", "sun does not set"]]) {
  const g = dialGeometry({ hand: 40, kind, sunrise: null, sunset: null }, CX, CY, R);
  assert.equal(g.marks.length, 0);
  assert.equal(g.note, note);
}
assert.equal(dialGeometry(state({}), CX, CY, R).note, null);

// 5. Ticks and labels: 24 hourly ticks, numerals at 0, 6, 12, 18 only, inside the rim.
{
  const g = dialGeometry(state({}), CX, CY, R);
  assert.equal(g.ticks.length, 24);
  assert.deepEqual(g.labels.map((l) => l.text), ["0", "6", "12", "18"]);
  for (const l of g.labels) assert.ok(Math.hypot(l.x - CX, l.y - CY) < R, "numerals sit inside the ring");
  const noon = g.ticks.find((t) => t.hour === 12);
  assert.ok(near(noon.x2, CX) && noon.y2 < CY, "12 is at the top");
}

// 6. Layout: moon above dial, no overlap, inside the picture, over the slider ranges.
for (const moonScale of [0.4, 0.7, 1.1]) {
  for (const gap of [0.05, 0.25, 0.6]) {
    const L = layout(480, { moonScale, gap });
    const moonBottom = L.moon.cy + L.moon.radius;
    const dialTop = L.dial.cy - L.dial.radius;
    assert.ok(moonBottom < dialTop, `moon ${moonScale} gap ${gap}: no overlap`);
    assert.ok(near(dialTop - moonBottom, gap * L.dial.radius, 1e-6), "gap is as asked");
    assert.ok(L.moon.cy - L.moon.radius > 0, "moon inside the top edge");
    assert.ok(L.dial.cy + L.dial.radius < L.height, "dial inside the bottom edge");
    assert.ok(L.dial.cx - L.dial.radius > 0 && L.moon.cx + L.moon.radius < L.width, "inside the sides");
    assert.ok(near(L.moon.radius, moonScale * L.dial.radius, 1e-9), "moon sized from the dial");
  }
}
assert.ok(layout().height > layout().width, "a portrait piece by default");
assert.equal(LAYOUT_DEFAULTS.moonScale, 0.7);

// 7. The moon's light reaches the dial's top more than its bottom, and a full moon
//    lights it more than a crescent.
{
  const L = layout();
  const p = { psi: 180 };
  const top = glowAt(L.dial.cx, L.dial.cy - L.dial.radius, L.moon, p);
  const bottom = glowAt(L.dial.cx, L.dial.cy + L.dial.radius, L.moon, p);
  assert.ok(top > 4 * bottom, `dial top ${top.toFixed(3)} vs bottom ${bottom.toFixed(4)}`);
  assert.ok(top > glowAt(L.dial.cx, L.dial.cy - L.dial.radius, L.moon, { psi: 40 }));
}

// 8. The registry says what the dial models and idealises.
for (const r of DIAL_RENDERERS) assert.ok(r.id && r.name && r.mechanism && r.idealises);

console.log("dial tests passed");
