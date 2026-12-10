// How the 3D model's moving parts are turned from the motors' angles (ADR 0005).
//
// Angles come from the clock's program (firmware/controller.py). Axes are the
// model's own (cad/model.py): z is up, the viewer is toward -y.
//   shade: about the vertical axis; zero covers the viewer's side.
//   hand and marks: clockwise from the top of the dial as seen from the front,
//   which is a positive turn about +y, measured from the angle each is drawn at.

/** Which motor turns which part. */
export const MOTOR_PARTS = { shade: "shade", hand: "hand", sunrise: "sunrise_mark", sunset: "sunset_mark" };

/** Rotation of a part: { axis, radians }. `rest` is the angle it is drawn at. */
export function partRotation(part, motorDegrees, rest = 0) {
  const axis = part === "shade" ? "z" : "y";
  return { axis, radians: ((motorDegrees - rest) * Math.PI) / 180 };
}

/** Where each part moves, in the model's own axes and metres, when pulled apart. */
export const EXPLODE = {
  globe: [0, -0.46, 0],
  shade: [0, -0.23, 0],
  led: [0, -0.08, 0.07],
  shaft: [0, -0.08, -0.05],
  dial: [0, -0.12, 0],
  hand: [0, -0.25, 0],
  sunrise_mark: [0, -0.19, 0],
  sunset_mark: [0, -0.19, 0],
  case: [0, 0, 0],
};

/**
 * How brightly the 3D view glows for an LED duty cycle (0 to 1) and the lit share of the
 * moon (0 new, 1 full): 0 to 1. A picture of the idea, not a measure of light.
 */
export function moonLight(duty, lit) {
  const d = Math.min(1, Math.max(0, duty));
  const l = Math.min(1, Math.max(0, lit));
  return d * (0.2 + 0.8 * l);
}
