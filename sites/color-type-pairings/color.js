// Pure colour science: sRGB <-> OKLab/OKLCH, CSS Color 4 gamut mapping,
// WCAG 2.x contrast and colour-vision-deficiency simulation. No DOM.
//
// Sources (see the page for links):
// - Conversion matrices and the gamut-mapping algorithm: CSS Color Module
//   Level 4 (W3C), sample code and "Binary Search Gamut Map with Local MINDE".
//   OKLab itself is by Björn Ottosson.
// - Relative luminance and contrast ratio: WCAG 2.2 definitions.
// - CVD matrices: Machado, Oliveira & Fernandes (2009), severity 1.0, as
//   tabulated by colour-science and applied to linear RGB (as DaltonLens does).

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#rgb" / "#rrggbb" -> [r, g, b] in 0..1, or null. */
export function hexToRgb(text) {
  if (typeof text !== "string") return null;
  const match = HEX_RE.exec(text.trim());
  if (!match) return null;
  let digits = match[1];
  if (digits.length === 3) digits = [...digits].map((c) => c + c).join("");
  const n = Number.parseInt(digits, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** [r, g, b] in 0..1 -> "#rrggbb" (clamped and rounded to 8 bits). */
export function rgbToHex(rgb) {
  return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

export function normalizeHex(text) {
  const rgb = hexToRgb(text);
  return rgb ? rgbToHex(rgb) : null;
}

/** sRGB transfer function, extended to negative values by reflection (CSS Color 4). */
export function srgbToLinear(c) {
  const sign = c < 0 ? -1 : 1;
  const abs = Math.abs(c);
  return abs <= 0.04045 ? c / 12.92 : sign * Math.pow((abs + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c) {
  const sign = c < 0 ? -1 : 1;
  const abs = Math.abs(c);
  return abs > 0.0031308 ? sign * (1.055 * Math.pow(abs, 1 / 2.4) - 0.055) : 12.92 * c;
}

function mul(m, v) {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

// CSS Color 4: linear sRGB <-> XYZ (D65).
const LIN_SRGB_TO_XYZ = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const XYZ_TO_LIN_SRGB = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];
// CSS Color 4: XYZ (D65) <-> OKLab.
const XYZ_TO_LMS = [
  [0.819022437996703, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
];
const LMS_TO_OKLAB = [
  [0.210454268309314, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.42859224204858, 0.450593709617411],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
];
const LMS_TO_XYZ = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.112286803280317, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];
const OKLAB_TO_LMS = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];

export function linearSrgbToXyz(rgb) {
  return mul(LIN_SRGB_TO_XYZ, rgb);
}

export function xyzToLinearSrgb(xyz) {
  return mul(XYZ_TO_LIN_SRGB, xyz);
}

export function xyzToOklab(xyz) {
  const lms = mul(XYZ_TO_LMS, xyz).map((c) => Math.cbrt(c));
  return mul(LMS_TO_OKLAB, lms);
}

export function oklabToXyz(lab) {
  const lms = mul(OKLAB_TO_LMS, lab).map((c) => c * c * c);
  return mul(LMS_TO_XYZ, lms);
}

const ACHROMATIC = 0.000004; // chroma below this has no meaningful hue (CSS Color 4 sample code)

export function oklabToOklch([L, a, b]) {
  const C = Math.sqrt(a * a + b * b);
  let H = (Math.atan2(b, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return [L, C, C < ACHROMATIC ? 0 : H];
}

export function oklchToOklab([L, C, H]) {
  const h = (H * Math.PI) / 180;
  return [L, C * Math.cos(h), C * Math.sin(h)];
}

/** Gamma-encoded sRGB (0..1) -> OKLCH [L 0..1, C, H degrees]. */
export function srgbToOklch(rgb) {
  return oklabToOklch(xyzToOklab(linearSrgbToXyz(rgb.map(srgbToLinear))));
}

/** OKLCH -> gamma-encoded sRGB, without clipping (may be out of 0..1). */
export function oklchToSrgb(lch) {
  return xyzToLinearSrgb(oklabToXyz(oklchToOklab(lch))).map(linearToSrgb);
}

export function inGamut(rgb, epsilon = 1e-6) {
  return rgb.every((v) => v >= -epsilon && v <= 1 + epsilon);
}

export function clipRgb(rgb) {
  return rgb.map((v) => Math.min(1, Math.max(0, v)));
}

/** Euclidean distance in OKLab (deltaE OK). */
export function deltaEOK(labA, labB) {
  return Math.hypot(labA[0] - labB[0], labA[1] - labB[1], labA[2] - labB[2]);
}

function srgbToOklab(rgb) {
  return xyzToOklab(linearSrgbToXyz(rgb.map(srgbToLinear)));
}

/**
 * CSS Color 4 "binary search gamut map with local MINDE": reduce chroma at
 * constant lightness and hue until clipping the colour into sRGB changes it by
 * less than one just-noticeable difference (deltaE OK 0.02).
 * Returns an in-gamut sRGB triple (0..1).
 */
export function gamutMapOklch(lch) {
  const [L, C, H] = lch.map((v) => (Number.isFinite(v) ? v : 0));
  if (L >= 1) return [1, 1, 1];
  if (L <= 0) return [0, 0, 0];
  const origin = [L, Math.max(0, C), H];
  const direct = oklchToSrgb(origin);
  if (inGamut(direct)) return clipRgb(direct);
  const JND = 0.02;
  const epsilon = 0.0001;
  const delta = (rgbClipped, lchCurrent) => deltaEOK(srgbToOklab(rgbClipped), oklchToOklab(lchCurrent));
  let current = [...origin];
  let clipped = clipRgb(oklchToSrgb(current));
  let E = delta(clipped, current);
  if (E < JND) return clipped;
  let min = 0;
  let max = origin[1];
  let minInGamut = true;
  while (max - min > epsilon) {
    const chroma = (min + max) / 2;
    current = [L, chroma, H];
    const rgb = oklchToSrgb(current);
    if (minInGamut && inGamut(rgb)) {
      min = chroma;
      continue;
    }
    clipped = clipRgb(rgb);
    E = delta(clipped, current);
    if (E < JND) {
      if (JND - E < epsilon) return clipped;
      minInGamut = false;
      min = chroma;
    } else {
      max = chroma;
    }
  }
  return clipped;
}

export function oklchToHex(lch) {
  return rgbToHex(gamutMapOklch(lch));
}

export function hexToOklch(hex) {
  const rgb = hexToRgb(hex);
  return rgb ? srgbToOklch(rgb) : null;
}

/** Format OKLCH as a CSS oklch() value. */
export function formatOklch([L, C, H]) {
  return `oklch(${(L * 100).toFixed(1)}% ${C.toFixed(3)} ${H.toFixed(1)})`;
}

// ---------- WCAG 2.x ----------

/** WCAG relative luminance of gamma-encoded sRGB (0..1). */
export function relativeLuminance(rgb) {
  const [R, G, B] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const WCAG_THRESHOLDS = Object.freeze({ aaNormal: 4.5, aaLarge: 3, aaaNormal: 7, aaaLarge: 4.5 });

/**
 * Pass/fail per WCAG 2.x success criterion. Large text is at least 18 pt
 * (24 px) or 14 pt (about 18.66 px) bold. Ratios are compared unrounded.
 */
export function wcagRating(ratio) {
  const r = Number.isFinite(ratio) ? ratio : 0;
  return {
    aaNormal: r >= WCAG_THRESHOLDS.aaNormal,
    aaLarge: r >= WCAG_THRESHOLDS.aaLarge,
    aaaNormal: r >= WCAG_THRESHOLDS.aaaNormal,
    aaaLarge: r >= WCAG_THRESHOLDS.aaaLarge,
  };
}

/** Show a ratio truncated (never rounded up) to two decimals, so 4.499 never reads as 4.50. */
export function formatRatio(ratio) {
  return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}

// ---------- Colour vision deficiency ----------

/** Machado et al. (2009) simulation matrices for dichromacy (severity 1.0), linear RGB. */
export const CVD_MATRICES = Object.freeze({
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
});

export const CVD_TYPES = Object.freeze(["none", ...Object.keys(CVD_MATRICES)]);

/** Simulate how a colour looks with a colour vision deficiency. Unknown types return the colour unchanged. */
export function simulateCvd(rgb, type) {
  const m = CVD_MATRICES[type];
  if (!m || !Object.hasOwn(CVD_MATRICES, type)) return [...rgb];
  const linear = rgb.map(srgbToLinear);
  return clipRgb(mul(m, linear)).map(linearToSrgb);
}

export function simulateHex(hex, type) {
  const rgb = hexToRgb(hex);
  return rgb ? rgbToHex(simulateCvd(rgb, type)) : null;
}
