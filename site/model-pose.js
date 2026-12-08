// How the half shade of the 3D model is turned for a phase angle (ADR 0004).
//
// The CAD model draws the shade at new moon, covering the viewer's side. Its
// node's local z axis is the vertical (cad/model.py), and turning it by minus
// the phase angle gives the same lit side as shade() in moon.js: waxing light
// on the right, or on the left when mirrored for the southern hemisphere.

export function shadeAngle(psiDegrees, mirror = false) {
  return ((mirror ? 1 : -1) * psiDegrees * Math.PI) / 180;
}

/** Where each part moves, in the model's own axes and metres, when pulled apart. */
export const EXPLODE = {
  globe: [0, -0.46, 0],
  shade: [0, -0.23, 0],
  led: [0, -0.08, 0.07],
  shaft: [0, -0.08, -0.05],
  dial: [0, -0.12, 0],
  case: [0, 0, 0],
};
