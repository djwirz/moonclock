// Time travel (slice 5, spec 8.5): the maths behind playback, with no page in
// it so Node can test it. An instant is one UTC millisecond value; the page
// turns it into the core's (day, sec, offset) each frame. Keeping the instant
// itself, not the date and time fields, is what lets playback cross a
// daylight-saving change: on the repeated hour the fields can only name the
// first instant, but the instant keeps counting.

/** What one second of playback covers, and how far one step moves. */
export const UNITS = [
  { id: "hour", label: "1 hour a second", seconds: 3600, stepLabel: "1 hour" },
  { id: "day", label: "1 day a second", seconds: 86400, stepLabel: "1 day" },
  { id: "tenDays", label: "10 days a second", seconds: 864000, stepLabel: "10 days" },
];

/** Playback stops here: the low-order series are not claimed beyond it. */
export const MIN_MS = Date.UTC(1950, 0, 1);
export const MAX_MS = Date.UTC(2100, 0, 1);

/** Longest real time one frame may account for, so a stalled tab does not leap. */
export const MAX_FRAME_SECONDS = 0.1;

export function clampMs(ms) {
  return Math.min(MAX_MS, Math.max(MIN_MS, ms));
}

/**
 * The instant after `dtSeconds` of real time at `unit`. Returns
 * `{ ms, atLimit }`; `atLimit` is true when it hit the end of the range.
 */
export function advance(ms, dtSeconds, unit) {
  const dt = Math.min(Math.max(dtSeconds, 0), MAX_FRAME_SECONDS);
  const next = ms + dt * unit.seconds * 1000;
  const clamped = clampMs(next);
  return { ms: clamped, atLimit: clamped !== next };
}

/** One step forward (direction 1) or back (-1) by the unit's step. */
export function step(ms, unit, direction) {
  return clampMs(ms + direction * unit.seconds * 1000);
}

/** Does the browser ask for less motion? Safe where matchMedia is missing. */
export function prefersReducedMotion(win) {
  return Boolean(win && win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
}
