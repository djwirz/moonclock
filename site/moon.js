// The moon, drawn from a mechanism (slice 3, spec 6.1, ADR 0003).
//
// Mechanism modelled ("half-shade"): a fixed translucent globe with the lunar
// surface in its thickness, as in a lithophane; a light at the centre; inside
// the globe an opaque half shade that turns once per lunar month. The surface
// markings stay still while the shadow moves across them.
//
// A point on the front of the globe, (x, y, z) on the unit sphere with the
// viewer on +z and x to the right, is lit when the light can reach it past the
// shade. With the shade's plane through the centre, that is
//     x*sin(psi) - z*cos(psi) > 0
// where psi is the phase angle from the core: 0 new, 90 first quarter, 180
// full. The terminator is a true great circle, so crescent and gibbous shapes
// come out right with no special cases.
//
// What it idealises (do not read optics into it): a perfect point source, an
// infinitely thin shade with a soft edge set by a parameter, no diffusion or
// bleed inside the shell, an orthographic view, no libration, and a wall glow
// that is a computed falloff, not a light-transport simulation.
//
// Pure functions on plain arrays, so they run in Node tests and in the browser.

export const DEFAULTS = {
  psi: 180,            // phase angle in degrees
  mirror: false,       // true shows the moon as seen from the southern hemisphere
  edge: 0.05,          // soft edge of the shade, in sine units (0 = razor)
  glowReach: 0.8,      // wall glow falloff length, in moon radii
  glowStrength: 0.55,  // wall glow brightness, 0..1
  newMoonGlow: 0,      // faint glow kept at new moon, 0..1
  contrast: 1.0,       // surface markings: 0 flat, 1 as mapped, above 1 stronger
  moonRadius: 0.3,     // default moon radius as a fraction of the canvas width
};

const ROOM = [3, 3, 4];            // the unlit room, near black
const LIGHT = [255, 244, 214];     // warm white from the lamp inside

function smoothstep(a, b, x) {
  if (b <= a) return x >= a ? 1 : 0;
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * How lit a front-hemisphere point is, 0..1.
 * @param {number} x  right, in moon radii
 * @param {number} z  toward the viewer
 * @param {number} psi phase angle in degrees
 * @param {number} edge soft edge of the shade
 */
export function shade(x, z, psi, edge) {
  const a = (psi * Math.PI) / 180;
  const d = x * Math.sin(a) - z * Math.cos(a);
  return smoothstep(-edge, edge, d);
}

/** Bilinear grey value 0..1 from an equirectangular map, wrapping in longitude. */
export function sampleMap(map, lon, lat) {
  const u = (lon / (2 * Math.PI) + 0.5) * map.width - 0.5;
  const v = Math.min(map.height - 1, Math.max(0, (0.5 - lat / Math.PI) * map.height - 0.5));
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const fx = u - x0;
  const fy = v - y0;
  const px = (x, y) => map.data[Math.min(map.height - 1, y) * map.width + ((x % map.width) + map.width) % map.width] / 255;
  const top = px(x0, y0) * (1 - fx) + px(x0 + 1, y0) * fx;
  const bottom = px(x0, y0 + 1) * (1 - fx) + px(x0 + 1, y0 + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

/** Lithophane transmission from a map grey: dark maria are thick, so dimmer. */
function surfaceTone(grey, contrast) {
  const norm = Math.min(1, Math.max(0, (grey - 0.25) / 0.55));
  return 0.3 + 0.7 * Math.pow(norm, contrast);
}

// A small deterministic hash so dark gradients do not band; same output in
// Node and the browser.
function noise(i) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296 - 0.5;
}

/**
 * Wall light from the moon at a point, 0..1 (before any fade at the picture's
 * edge). Falls off with distance from the rim, favours the lit side, and is
 * scaled by how much of the globe is lit. The dial uses this too, so the
 * moon's light falls on the whole piece from one source.
 * @param {number} x  pixel position
 * @param {number} y
 * @param {{cx:number,cy:number,radius:number}} moon  centre and radius in pixels
 * @param {object} params  see DEFAULTS
 */
export function glowAt(x, y, moon, params) {
  return wallLight(x, y, moon, wallConstants({ ...DEFAULTS, ...params }));
}

// Everything in the wall light that does not depend on the pixel, computed once
// per picture rather than once per pixel.
function wallConstants(p) {
  const a = (p.psi * Math.PI) / 180;
  return {
    sinPsi: Math.sin(a),
    side: p.mirror ? -1 : 1,
    strength: p.glowStrength * Math.max((1 - Math.cos(a)) / 2, p.newMoonGlow),
    reach: p.glowReach,
  };
}

function wallLight(x, y, moon, k) {
  const nx = (x - moon.cx) / moon.radius;
  const ny = (y - moon.cy) / moon.radius;
  const r = Math.hypot(nx, ny);
  if (r <= 0.98) return 0;
  const lean = 1 + 0.6 * (nx / r) * k.side * k.sinPsi; // favours the lit side
  return (k.strength * lean * Math.exp(-(r - 1) / k.reach)) / (1 + 0.15 * (r - 1));
}

/**
 * Fill an RGBA buffer (width x height) with the room, the lit moon and its
 * light on the wall. The moon sits at params.cx, params.cy with params.radius
 * pixels; by default it is centred with radius moonRadius * width.
 * @param {Uint8ClampedArray} buf  length width*height*4
 * @param {number} width
 * @param {number} height
 * @param {object} params  see DEFAULTS
 * @param {{width:number,height:number,data:Uint8Array}} map  grey surface map
 */
export function renderMoon(buf, width, height, params, map) {
  const p = { ...DEFAULTS, ...params };
  const moon = {
    cx: p.cx ?? width / 2,
    cy: p.cy ?? height / 2,
    radius: p.radius ?? p.moonRadius * width,
  };
  const side = p.mirror ? -1 : 1; // which side is lit while waxing
  const k = wallConstants(p);
  const fadeX = 0.16 * width;
  const fadeY = 0.16 * height;

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const i = py * width + px;
      const nx = (px + 0.5 - moon.cx) / moon.radius;
      const ny = (py + 0.5 - moon.cy) / moon.radius;
      const r = Math.hypot(nx, ny);
      let wall = 0;
      if (r > 0.98) {
        wall = wallLight(px + 0.5, py + 0.5, moon, k);
        // Fade to the room's black toward the picture's edges, so it has no visible border.
        const ex = Math.min(px + 0.5, width - px - 0.5);
        const ey = Math.min(py + 0.5, height - py - 0.5);
        wall *= smoothstep(0, fadeX, ex) * smoothstep(0, fadeY, ey);
      }
      let level; // 0..1 lamp light reaching the eye at this pixel
      if (r < 1.02) {
        const z = Math.sqrt(Math.max(0, 1 - r * r));
        const lit = Math.max(shade(nx * side, z, p.psi, p.edge), p.newMoonGlow * 0.5);
        const lon = Math.atan2(nx, z);
        const lat = Math.asin(Math.max(-1, Math.min(1, -ny)));
        const grey = map ? sampleMap(map, lon, lat) : 0.8;
        level = lit * surfaceTone(grey, p.contrast);
        const cover = Math.min(1, Math.max(0, (1 - r) * moon.radius + 0.5)); // anti-aliased rim
        level = level * cover + wall * (1 - cover);
      } else {
        level = wall;
      }
      level = Math.min(1, Math.max(0, level));
      const n = noise(i) * 1.2;
      buf[i * 4] = ROOM[0] + (LIGHT[0] - ROOM[0]) * level + n;
      buf[i * 4 + 1] = ROOM[1] + (LIGHT[1] - ROOM[1]) * level + n;
      buf[i * 4 + 2] = ROOM[2] + (LIGHT[2] - ROOM[2]) * level + n;
      buf[i * 4 + 3] = 255;
    }
  }
}

// Swappable moon renderers (ADR 0003). Each says what it models and what it
// idealises, so designs can be compared fairly.
export const RENDERERS = [
  {
    id: "half-shade",
    name: "Half shade inside a fixed globe",
    mechanism: "A fixed translucent globe carries the surface in its thickness. A light at the centre is half covered by an opaque shade that turns once per lunar month.",
    idealises: "Point source, thin shade with an adjustable soft edge, no diffusion or bleed in the shell, orthographic view, no libration; the wall glow is a computed falloff.",
    render: renderMoon,
  },
];
