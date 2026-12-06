// Layout of the whole piece (spec 6.1): the moon above the dial, both on one
// wall. Pure numbers, no drawing. Both parts are sized from the dial's radius
// so one slider each answers "how big is the moon against the dial" and "how
// far apart are the two parts".

export const SCENE_WIDTH = 480;

export const LAYOUT_DEFAULTS = {
  moonScale: 0.7,  // moon radius as a fraction of the dial radius
  gap: 0.25,       // space between moon and dial, in dial radii
};

/**
 * @param {number} width  picture width in pixels
 * @param {{moonScale?:number, gap?:number}} params
 * @returns {{width:number, height:number,
 *   moon:{cx:number,cy:number,radius:number}, dial:{cx:number,cy:number,radius:number}}}
 */
export function layout(width = SCENE_WIDTH, params = {}) {
  const { moonScale, gap } = { ...LAYOUT_DEFAULTS, ...params };
  const dialRadius = 0.36 * width;
  const moonRadius = moonScale * dialRadius;
  const cx = width / 2;
  const top = 0.45 * moonRadius + 12;          // room above the moon for its glow
  const moonCy = top + moonRadius;
  const dialCy = moonCy + moonRadius + gap * dialRadius + dialRadius;
  const height = Math.ceil(dialCy + dialRadius + 0.3 * dialRadius);
  return {
    width,
    height,
    moon: { cx, cy: moonCy, radius: moonRadius },
    dial: { cx, cy: dialCy, radius: dialRadius },
  };
}
