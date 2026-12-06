// Plain drawing of the clock state (slice 2). Not the real moon or dial: those
// come in slices 3 and 4. Angles are degrees clockwise from the top; noon is
// at the top of the 24-hour dial, midnight at the bottom.

const NS = "http://www.w3.org/2000/svg";

function el(name, attrs, parent, text) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

function polar(cx, cy, r, angle) {
  const a = (angle * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

/** Hour of day (0..24) for a dial angle. */
export function hourOfAngle(angle) {
  return (((angle / 15 + 12) % 24) + 24) % 24;
}

export function formatHour(hour) {
  const total = Math.round(hour * 60) % 1440;
  const h = String(Math.floor(total / 60)).padStart(2, "0");
  const m = String(total % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function drawDial(svg, st) {
  svg.replaceChildren();
  const cx = 150, cy = 150, r = 115;
  el("circle", { cx, cy, r, class: "dial-face" }, svg);
  for (let h = 0; h < 24; h++) {
    const angle = h * 15 - 180; // hour 12 is at angle 0
    const major = h % 6 === 0;
    const [x1, y1] = polar(cx, cy, r - (major ? 14 : 8), angle);
    const [x2, y2] = polar(cx, cy, r, angle);
    el("line", { x1, y1, x2, y2, class: major ? "tick major" : "tick" }, svg);
    if (major) {
      const [tx, ty] = polar(cx, cy, r + 16, angle);
      el("text", { x: tx, y: ty + 4, class: "label", "text-anchor": "middle" }, svg, String(h));
    }
  }
  if (st.sunrise !== null) {
    const [x, y] = polar(cx, cy, r, st.sunrise);
    el("circle", { cx: x, cy: y, r: 7, class: "mark sunrise" }, svg);
  }
  if (st.sunset !== null) {
    const [x, y] = polar(cx, cy, r, st.sunset);
    el("circle", { cx: x, cy: y, r: 7, class: "mark sunset" }, svg);
  }
  const [hx, hy] = polar(cx, cy, r - 18, st.hand);
  el("line", { x1: cx, y1: cy, x2: hx, y2: hy, class: "hand" }, svg);
  el("circle", { cx, cy, r: 4, class: "hub" }, svg);
  if (st.kind !== "normal") {
    el("text", { x: cx, y: cy + 40, class: "note", "text-anchor": "middle" }, svg,
      st.kind === "polar_day" ? "sun does not set" : "sun does not rise");
  }
}

/**
 * A flat disc shaded by phase angle: lit on the right while waxing, as seen
 * from the northern hemisphere, mirrored in the south. A drawing of the phase
 * only; no glow, no surface, no mechanism (slice 3).
 */
export function drawMoon(svg, st, latitude) {
  svg.replaceChildren();
  const cx = 60, cy = 60, r = 50;
  el("circle", { cx, cy, r, class: "moon-dark" }, svg);
  let psi = st.phase_angle;
  const waxing = psi < 180;
  if (!waxing) psi = 360 - psi;
  const rx = r * Math.abs(Math.cos((psi * Math.PI) / 180));
  const gibbous = psi > 90;
  if (st.lit > 0.002) {
    const d = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} ` +
      `A ${rx} ${r} 0 0 ${gibbous ? 1 : 0} ${cx} ${cy - r} Z`;
    const mirror = waxing === (latitude >= 0) ? "" : `translate(${2 * cx} 0) scale(-1 1)`;
    el("path", { d, class: "moon-lit", transform: mirror }, svg);
  }
}
