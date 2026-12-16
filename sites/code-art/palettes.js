// Colour palettes shared by the code art and the spider webs. Scenes refer to colours only by
// key, and the renderers look the key up here, so an exported SVG can only ever contain these
// hex values.

export const COLOR_KEYS = Object.freeze([
  "bg", "bg2", "fg", "muted", "accent", "hi", "drop",
  "keyword", "identifier", "string", "number", "comment", "operator", "space",
]);

const p = (dark, bg, bg2, fg, muted, accent, hi, drop, keyword, identifier, string, number, comment, operator, space) =>
  Object.freeze({ dark, bg, bg2, fg, muted, accent, hi, drop, keyword, identifier, string, number, comment, operator, space });

export const PALETTES = Object.freeze({
  midnight: p(true, "#070b1a", "#1a2452", "#cfd8ff", "#56628f", "#ffcf5c", "#ffffff", "#a8dcff",
    "#ff6b9d", "#5ee7ff", "#b5f04a", "#ffb547", "#8c96c2", "#b69cff", "#2a3360"),
  neon: p(true, "#06020f", "#24063f", "#e9e3ff", "#5b3f8c", "#00f5d4", "#ffffff", "#7df9ff",
    "#ff2fd1", "#00e5ff", "#39ff88", "#fff23a", "#8a6cff", "#ff8a1f", "#2b1747"),
  ember: p(true, "#140806", "#4a170b", "#ffe1c7", "#7a3b26", "#ffd36b", "#fff6e8", "#ffc58a",
    "#ff5a36", "#ffb347", "#ffe08a", "#ff8fa3", "#a5735e", "#e86f4c", "#3a1a12"),
  ocean: p(true, "#021720", "#08445a", "#d4f6ff", "#2f6d80", "#ffd27a", "#ffffff", "#9ff3ff",
    "#4cc9f0", "#80ffdb", "#ffd166", "#f78c6b", "#5c8fa3", "#a0c4ff", "#0f3442"),
  forest: p(true, "#0b140d", "#20391f", "#e3f2d4", "#4d6b45", "#f2c14e", "#fbffef", "#c9f2c7",
    "#f2c14e", "#9be564", "#5fd3a5", "#f78154", "#7d9971", "#d7e8ba", "#1d2e1c"),
  paper: p(false, "#efe7d4", "#fffaf0", "#2b2420", "#9c8f7a", "#c8553d", "#ffffff", "#7fb0c9",
    "#b3261e", "#1f4e79", "#2e7d32", "#b56a00", "#8d8270", "#5b4b8a", "#d9cfb8"),
  daylight: p(false, "#e6edf8", "#ffffff", "#1d2433", "#8a96ad", "#ff7a59", "#ffffff", "#6fb7e6",
    "#d6336c", "#1c7ed6", "#2f9e44", "#f08c00", "#868e96", "#7048e8", "#d0d8e6"),
  ink: p(false, "#f4f4ef", "#ffffff", "#111111", "#8b8b8b", "#d7263d", "#ffffff", "#9fb4c7",
    "#111111", "#3d3d3d", "#d7263d", "#555555", "#a8a8a8", "#6b6b6b", "#e2e2dc"),
});

export const PALETTE_NAMES = Object.freeze(Object.keys(PALETTES));

/** The palette used when neither the link nor the visitor chose one. */
export const defaultPalette = (prefersDark) => (prefersDark ? "midnight" : "paper");

/** Output sizes in pixels: the scene is built in these units and exported at this size. */
export const SIZES = Object.freeze({
  square: Object.freeze([2048, 2048]),
  phone: Object.freeze([1179, 2556]),
  desktop: Object.freeze([2560, 1440]),
});
export const SIZE_NAMES = Object.freeze(Object.keys(SIZES));
