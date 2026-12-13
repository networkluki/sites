// Toy "text to 3D": keywords (English or Swedish) pick a parametric shape and modifiers.
// There is no AI here – it shows the idea (words → geometry) and the printability checks a
// generated model needs. Every shape is a stack of star-shaped slices r(θ, z), so it is closed
// (watertight) by construction.

export const MAX_PROMPT = 200;
export const BUILD_VOLUME = { x: 220, y: 220, z: 250 }; // mm, an illustrative desktop printer
export const OVERHANG_LIMIT = 45; // degrees from vertical, a common FDM rule of thumb
export const MIN_WALL = 0.9; // mm, two extrusion lines of 0.45 mm
const DEFAULT_HEIGHT = 60;
const DEFAULT_RADIUS = 20;

const TAU = Math.PI * 2;
const square = (a) => 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
const star = (n) => (a) => {
  const f = ((a / TAU) * n) % 1;
  const tri = Math.abs(((f + 1) % 1) - 0.5) * 2; // 1 at the tips, 0 between
  return 0.5 + 0.5 * tri;
};
const gear = (n) => (a) => 0.86 + 0.14 * Math.tanh(4 * Math.cos(n * a));

export const SHAPES = {
  vase: { words: ["vase", "vas", "vasen"], hollow: true, profile: (u) => 0.65 + 0.35 * Math.sin(Math.PI * (0.1 + 0.8 * u)), section: () => 1 },
  cup: { words: ["cup", "mug", "kopp", "mugg", "koppen"], hollow: true, profile: (u) => 0.85 + 0.15 * u, section: () => 1, heightScale: 0.75 },
  bowl: { words: ["bowl", "skål", "skal"], hollow: true, profile: (u) => 0.35 + 0.65 * Math.sqrt(u), section: () => 1, heightScale: 0.5, radiusScale: 1.6 },
  box: { words: ["box", "cube", "låda", "kub", "lådan"], hollow: false, profile: () => 1, section: square, heightScale: 0.6, radiusScale: 1 },
  cylinder: { words: ["cylinder", "tube", "pipe", "rör", "cylindern"], hollow: false, profile: () => 1, section: () => 1 },
  cone: { words: ["cone", "kon", "strut"], hollow: false, profile: (u) => 1 - 0.97 * u, section: () => 1 },
  pyramid: { words: ["pyramid", "pyramiden"], hollow: false, profile: (u) => 1 - 0.97 * u, section: square },
  sphere: { words: ["sphere", "ball", "globe", "klot", "boll", "kula", "sfär"], hollow: false, profile: (u) => Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), section: () => 1, heightScale: 2 / 3, radiusScale: 1 },
  star: { words: ["star", "stjärna", "stjärnan"], hollow: false, profile: () => 1, section: star, points: 5, heightScale: 0.3, radiusScale: 1.5 },
  gear: { words: ["gear", "cog", "kugghjul", "kugge"], hollow: false, profile: () => 1, section: gear, points: 12, heightScale: 0.2, radiusScale: 1.5 },
  tower: { words: ["tower", "torn", "tornet", "skyscraper", "skyskrapa"], hollow: false, profile: (u) => 1 - 0.3 * u, section: square, heightScale: 2.5, radiusScale: 0.6 },
};
export const SHAPE_IDS = Object.keys(SHAPES);

const MODIFIERS = {
  tall: ["tall", "high", "hög", "högt", "höga", "lång", "långt"],
  short: ["short", "low", "flat", "låg", "lågt", "platt", "kort"],
  small: ["small", "tiny", "mini", "little", "liten", "litet", "lilla", "små"],
  big: ["big", "large", "huge", "giant", "stor", "stort", "stora", "enorm", "jättestor"],
  wide: ["wide", "fat", "thick", "bred", "brett", "breda", "tjock"],
  narrow: ["narrow", "slim", "smal", "smalt", "smala"],
  twisted: ["twisted", "twist", "spiral", "twisting", "vriden", "vridet", "vridna", "snurrad"],
  hollow: ["hollow", "empty", "ihålig", "ihåligt", "tom"],
  solid: ["solid", "massiv", "massivt", "fylld"],
  thin: ["thin", "tunn", "tunt", "tunna"],
  handle: ["handle", "handtag", "öra"],
};
const POINT_WORDS = ["points", "point", "teeth", "tooth", "spikes", "uddar", "udd", "tänder", "kuggar", "spetsar"];
const FILLER = new Set([
  "a", "an", "the", "with", "and", "of", "for", "my", "very", "that", "is", "in", "to", "make", "print", "create", "design", "me", "please",
  "en", "ett", "med", "och", "av", "för", "min", "mitt", "mycket", "som", "är", "i", "till", "gör", "skriv", "ut", "skapa", "designa", "mig", "tack", "lite",
]);

/** Split a prompt into lowercase word tokens (letters incl. å/ä/ö, digits, decimals). */
export function tokenize(text) {
  const s = String(text ?? "").slice(0, MAX_PROMPT).toLowerCase();
  return s.match(/[\p{L}]+|\d+(?:[.,]\d+)?/gu) ?? [];
}

/** Parse a prompt into a shape specification. Unknown words are reported, never executed. */
export function parsePrompt(text) {
  const tokens = tokenize(text);
  const spec = {
    shape: null,
    height: DEFAULT_HEIGHT,
    radius: DEFAULT_RADIUS,
    twist: 0,
    hollow: null,
    wall: 2,
    points: null,
    recognised: [],
    ignored: [],
    notes: [],
    sizeGiven: false,
    truncated: String(text ?? "").length > MAX_PROMPT,
  };
  const mods = new Set();
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    if (/^\d/.test(tok)) {
      const value = Number(tok.replace(",", "."));
      if (next === "mm" || next === "cm") {
        const mm = next === "cm" ? value * 10 : value;
        spec.height = Math.min(400, Math.max(5, mm));
        spec.sizeGiven = true;
        spec.recognised.push(`${tok} ${next}`);
        i += 1;
        continue;
      }
      if (POINT_WORDS.includes(next)) {
        spec.points = Math.min(24, Math.max(3, Math.round(value)));
        spec.recognised.push(`${tok} ${next}`);
        i += 1;
        continue;
      }
      spec.ignored.push(tok);
      continue;
    }
    const shape = SHAPE_IDS.find((id) => SHAPES[id].words.includes(tok));
    if (shape) {
      if (!spec.shape) spec.shape = shape;
      else if (shape !== spec.shape) spec.notes.push("oneShape");
      spec.recognised.push(tok);
      continue;
    }
    const mod = Object.keys(MODIFIERS).find((m) => MODIFIERS[m].includes(tok));
    if (mod) {
      mods.add(mod);
      spec.recognised.push(tok);
      continue;
    }
    if (!FILLER.has(tok)) spec.ignored.push(tok);
  }
  if (!spec.shape) return { ...spec, notes: [...new Set([...spec.notes, "noShape"])] };
  const def = SHAPES[spec.shape];
  if (!spec.sizeGiven) spec.height = DEFAULT_HEIGHT * (def.heightScale ?? 1);
  spec.radius = DEFAULT_RADIUS * (def.radiusScale ?? 1);
  let scale = 1;
  if (mods.has("small")) scale *= 0.5;
  if (mods.has("big")) scale *= 2;
  if (!spec.sizeGiven) spec.height *= scale;
  spec.radius *= scale;
  // An explicit size wins over "tall" and "short".
  if (mods.has("tall") && !spec.sizeGiven) spec.height *= 1.6;
  if (mods.has("short") && !spec.sizeGiven) spec.height *= 0.5;
  if (mods.has("wide")) spec.radius *= 1.5;
  if (mods.has("narrow")) spec.radius *= 0.6;
  const round = spec.shape === "sphere" && !mods.has("tall") && !mods.has("short");
  if (round && !spec.sizeGiven) spec.height = spec.radius * 2;
  spec.height = Math.min(400, Math.max(5, spec.height));
  // An explicit size of a sphere is its diameter: keep it, and keep the sphere round.
  if (round && spec.sizeGiven) spec.radius = spec.height / 2;
  if (mods.has("twisted")) spec.twist = 90;
  spec.hollow = mods.has("solid") ? false : mods.has("hollow") ? true : def.hollow;
  if (mods.has("thin")) spec.wall = 0.6;
  if (spec.points === null) spec.points = def.points ?? null;
  if (mods.has("handle")) spec.notes.push("handle");
  return spec;
}

/** Radius (mm) of the slice at height fraction u (0–1) and angle a (radians). */
export function radiusAt(spec, u, a) {
  const def = SHAPES[spec.shape];
  const section = def.points ? def.section(spec.points ?? def.points) : def.section;
  const twist = ((spec.twist * Math.PI) / 180) * u;
  return spec.radius * def.profile(u) * section(a - twist);
}

/** Polygon (array of [x, y]) for the slice at height fraction u. */
export function sliceOutline(spec, u, sides = 96) {
  const pts = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (TAU * i) / sides;
    const r = radiusAt(spec, u, a);
    pts.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return pts;
}

function area(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    s += x0 * y1 - x1 * y0;
  }
  return Math.abs(s) / 2;
}

/** Printability checks: overhangs, bed contact, wall thickness, size, slenderness. */
export function printability(spec, { steps = 80, sides = 72 } = {}) {
  if (!spec.shape) return null;
  const dz = spec.height / steps;
  let maxOverhang = 0;
  let maxR = 0;
  for (let k = 0; k <= steps; k += 1) {
    const u = k / steps;
    for (let i = 0; i < sides; i += 1) {
      const a = (TAU * i) / sides;
      const r = radiusAt(spec, u, a);
      maxR = Math.max(maxR, r);
      if (k > 0) {
        const below = radiusAt(spec, (k - 1) / steps, a);
        const angle = (Math.atan2(r - below, dz) * 180) / Math.PI;
        maxOverhang = Math.max(maxOverhang, angle);
      }
    }
  }
  let midR = 0;
  for (let i = 0; i < sides; i += 1) midR += radiusAt(spec, 0.5, (TAU * i) / sides) / sides;
  const baseArea = area(sliceOutline(spec, 0.02));
  let maxArea = 0;
  for (let k = 0; k <= 20; k += 1) maxArea = Math.max(maxArea, area(sliceOutline(spec, k / 20)));
  const checks = [];
  checks.push({ id: "overhang", ok: maxOverhang <= OVERHANG_LIMIT, value: maxOverhang });
  checks.push({ id: "base", ok: baseArea >= 0.15 * maxArea, value: maxArea ? baseArea / maxArea : 0 });
  if (spec.hollow) checks.push({ id: "wall", ok: spec.wall >= MIN_WALL, value: spec.wall });
  const fits = 2 * maxR <= Math.min(BUILD_VOLUME.x, BUILD_VOLUME.y) && spec.height <= BUILD_VOLUME.z;
  checks.push({ id: "fits", ok: fits, value: { width: 2 * maxR, height: spec.height } });
  const slender = spec.height / (2 * Math.max(0.01, midR));
  checks.push({ id: "slender", ok: slender <= 8, value: slender });
  checks.push({ id: "watertight", ok: true, value: null });
  return { checks, maxOverhang, width: 2 * maxR, height: spec.height, ok: checks.every((c) => c.ok) };
}
