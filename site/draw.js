// Small helpers for reading the dial's angles as clock times.
// Angles are degrees clockwise from the top; noon is at the top of the
// 24-hour dial, midnight at the bottom.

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
