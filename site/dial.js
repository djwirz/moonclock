// The 24-hour dial (slice 4, spec 6.1). One revolution a day, noon at the top,
// midnight at the bottom, so sunrise sits on the left and sunset on the right.
// One hand, two marks on the rim. Civil time: the page gives hand and marks
// already shifted by the zone's offset.
//
// `dialGeometry` is pure (positions only) and tested in Node; `drawDial` paints
// those positions on a canvas context. What it idealises: a flat painted face,
// lit only as `light(x, y)` says. No material, no depth, no shadows.

/** Clockwise angle in degrees from the top for an hour of the day. Noon is 0. */
export function angleOfHour(hour) {
  return (hour - 12) * 15;
}

function point(cx, cy, r, angle) {
  const a = (angle * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

export const DIAL_RENDERERS = [
  {
    id: "face-24h",
    name: "24-hour face, one hand, two rim marks",
    mechanism: "A fixed face turns once a day under a hand: noon at the top, midnight at the bottom. Sunrise and sunset are two marks that move along the rim through the year.",
    idealises: "A flat painted face lit only by the moon's glow and a little self-light on the hand and marks; no material, depth or shadow.",
  },
];

/**
 * Positions for everything on the dial.
 * @param {{hand:number, kind:string, sunrise:number|null, sunset:number|null}} state
 *   angles in degrees clockwise from the top, as clock_state gives them
 */
export function dialGeometry(state, cx, cy, r) {
  const ticks = [];
  const labels = [];
  for (let h = 0; h < 24; h++) {
    const angle = angleOfHour(h);
    const major = h % 6 === 0;
    const [x1, y1] = point(cx, cy, r - (major ? 16 : 9), angle);
    const [x2, y2] = point(cx, cy, r - 2, angle);
    ticks.push({ hour: h, major, x1, y1, x2, y2 });
    if (major) {
      const [x, y] = point(cx, cy, r - 32, angle);
      labels.push({ hour: h, text: String(h), x, y });
    }
  }
  const marks = [];
  if (state.sunrise !== null) marks.push({ kind: "sunrise", angle: state.sunrise, ...pos(cx, cy, r, state.sunrise) });
  if (state.sunset !== null) marks.push({ kind: "sunset", angle: state.sunset, ...pos(cx, cy, r, state.sunset) });
  const [hx, hy] = point(cx, cy, r - 22, state.hand);
  return {
    face: { cx, cy, r },
    ticks,
    labels,
    marks,
    hand: { angle: state.hand, x1: cx, y1: cy, x2: hx, y2: hy },
    note: state.kind === "polar_day" ? "sun does not set"
      : state.kind === "polar_night" ? "sun does not rise" : null,
  };
}

function pos(cx, cy, r, angle) {
  const [x, y] = point(cx, cy, r, angle);
  return { x, y };
}

const WARM = [255, 244, 214];
const SUNRISE = [240, 154, 74];
const SUNSET = [180, 139, 224];
const FACE_DARK = [9, 9, 12];
const FACE_LIT = [72, 68, 58];

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${clamp01(a).toFixed(3)})`;

/**
 * Paint the dial.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof dialGeometry>} geo
 * @param {{light:(x:number,y:number)=>number, markGlow:number}} opts
 *   light: 0..1 light on the wall at a point; markGlow: self-light of the hand
 *   and marks, 0..1, so the dial stays readable far from the moon's glow
 */
export function drawDial(ctx, geo, { light, markGlow }) {
  const { cx, cy, r } = geo.face;
  // Face: darker below, lighter nearest the moon, from the same light the wall gets.
  const grad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  for (let k = 0; k <= 4; k++) {
    const t = k / 4;
    grad.addColorStop(t, rgba(mix(FACE_DARK, FACE_LIT, clamp01(light(cx, cy - r + 2 * r * t) * 1.6)), 1));
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(WARM, 0.12 + light(cx, cy - r) * 0.9);
  ctx.stroke();

  const floor = 0.5 * markGlow; // ticks and numerals: the moon's light plus a little
  for (const t of geo.ticks) {
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.lineWidth = t.major ? 2.5 : 1.2;
    ctx.strokeStyle = rgba(WARM, Math.max(floor, light(t.x2, t.y2) * 1.5) * (t.major ? 1 : 0.75));
    ctx.stroke();
  }
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const l of geo.labels) {
    ctx.fillStyle = rgba(WARM, Math.max(floor, light(l.x, l.y) * 1.5));
    ctx.fillText(l.text, l.x, l.y);
  }

  const hand = geo.hand;
  ctx.beginPath();
  ctx.moveTo(hand.x1, hand.y1);
  ctx.lineTo(hand.x2, hand.y2);
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.strokeStyle = rgba(WARM, Math.max(markGlow, light((hand.x1 + hand.x2) / 2, (hand.y1 + hand.y2) / 2) * 1.5));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, 2 * Math.PI);
  ctx.fillStyle = rgba(WARM, Math.max(markGlow, light(cx, cy) * 1.5));
  ctx.fill();

  for (const m of geo.marks) {
    ctx.beginPath();
    ctx.arc(m.x, m.y, 8, 0, 2 * Math.PI);
    ctx.fillStyle = rgba(m.kind === "sunrise" ? SUNRISE : SUNSET, Math.max(markGlow * 1.4, light(m.x, m.y) * 1.5));
    ctx.fill();
  }
  if (geo.note) {
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillStyle = rgba(WARM, Math.max(floor, light(cx, cy + 46) * 1.5));
    ctx.fillText(geo.note, cx, cy + 46);
  }
}
