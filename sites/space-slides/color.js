// Colour helpers shared by the renderer and the page. Pure module.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Approximate sRGB colour of a black body at the given temperature in kelvin,
 * as seen by the eye (Tanner Helland's fit to Mitchell Charity's blackbody
 * table). Returns [r, g, b] in 0..1. Valid for about 1,000 K to 40,000 K.
 */
export function kelvinToRgb(kelvin) {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
  let r;
  let g;
  let b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  }
  if (t >= 66) b = 255;
  else if (t <= 19) b = 0;
  else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [clamp01(r / 255), clamp01(g / 255), clamp01(b / 255)];
}

export function rgbToCss([r, g, b]) {
  const to = (v) => Math.round(clamp01(v) * 255);
  return `rgb(${to(r)} ${to(g)} ${to(b)})`;
}

/** Piecewise-linear gradient lookup. stops: [[t, [r, g, b]], ...] sorted by t. */
export function gradient(stops, t, out = [0, 0, 0]) {
  if (t <= stops[0][0]) {
    const c = stops[0][1];
    out[0] = c[0];
    out[1] = c[1];
    out[2] = c[2];
    return out;
  }
  for (let i = 1; i < stops.length; i += 1) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const k = (t - t0) / (t1 - t0);
      out[0] = c0[0] + (c1[0] - c0[0]) * k;
      out[1] = c0[1] + (c1[1] - c0[1]) * k;
      out[2] = c0[2] + (c1[2] - c0[2]) * k;
      return out;
    }
  }
  const c = stops[stops.length - 1][1];
  out[0] = c[0];
  out[1] = c[1];
  out[2] = c[2];
  return out;
}
