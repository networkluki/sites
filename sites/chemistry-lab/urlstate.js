// The lab's state in the URL hash, for example
//   #s=build&mol=ethanol              a known molecule
//   #s=build&a=C.O&b=0_1_2            atoms, and bonds as atom_atom_order
//   #s=balance&r=propane&k=1.5.3.4    a reaction and its coefficients (or eq=… for an own equation)
//   #s=ph&sample=acetic&i=phenolphthalein&exponent=-1&ml=12.5
// The hash is untrusted: every part is checked against the known names, limits and valence rules,
// and what does not fit is ignored and reported. A hash without "=" is a link to a place in the page.
import { isPart } from "./elements.js?v=40013b9cc0";
import { MAX_COEFFICIENT, parseEquation } from "./equations.js?v=40013b9cc0";
import { MAX_ATOMS, addAtom, setBond } from "./molecule.js?v=40013b9cc0";
import { getMolecule } from "./molecules.js?v=40013b9cc0";
import { getReaction } from "./reactions.js?v=40013b9cc0";
import { SCENES, SLIDERS, defaultSettings, isIndicator, isSample, sliderValue } from "./settings.js?v=40013b9cc0";

export const MAX_HASH = 1200;
export const DEFAULT_SCENE = "build";
const KEYS = Object.freeze({ build: ["mol", "a", "b"], balance: ["r", "eq", "k"], ph: ["sample", "i"], rate: ["cat"], soda: [], heat: [] });

/** A molecule from the texts a and b, or null when anything in them is wrong. */
export function parseMolecule(a, b) {
  const atoms = a.split(".");
  if (!atoms.length || atoms.length > MAX_ATOMS || !atoms.every(isPart)) return null;
  let mol = { atoms: [], bonds: [] };
  atoms.forEach((el, i) => (mol = addAtom(mol, el, (i % 7) * 1.2, Math.floor(i / 7) * 1.2)));
  for (const text of b ? b.split(".") : []) {
    const m = /^(\d{1,2})_(\d{1,2})_([123])$/.exec(text);
    if (!m || mol.bonds.some((x) => x.a === Math.min(m[1], m[2]) && x.b === Math.max(m[1], m[2]))) return null;
    mol = setBond(mol, Number(m[1]), Number(m[2]), Number(m[3]));
    if (mol.error) return null;
  }
  return mol;
}
export const formatMolecule = (mol) => [`a=${mol.atoms.map((x) => x.el).join(".")}`, ...(mol.bonds.length ? [`b=${mol.bonds.map(({ a, b, n }) => `${a}_${b}_${n}`).join(".")}`] : [])];

/** Returns { scene, settings, invalid, plain }; scene is null for a plain hash or an unknown scene. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { scene: null, settings: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { scene: null, settings: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const scene = params.get("s");
  const invalid = [];
  const bad = (key) => invalid.includes(key) || invalid.push(key);
  const known = SCENES.includes(scene) ? ["s", ...KEYS[scene], ...Object.keys(SLIDERS[scene])] : ["s"];
  if (!SCENES.includes(scene)) return { scene: null, settings: null, invalid: ["s"], plain: false };
  for (const key of new Set(params.keys())) if (!known.includes(key)) bad(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  const settings = defaultSettings(scene);
  for (const [key, spec] of Object.entries(SLIDERS[scene])) {
    const raw = params.get(key);
    if (raw === null) continue;
    const value = /^-?\d{1,4}(\.\d{1,2})?$/.test(raw) ? sliderValue(spec, Number(raw)) : null;
    if (value === null) bad(key);
    else settings[key] = value;
  }
  if (scene === "build") {
    if (params.has("mol")) {
      if (getMolecule(params.get("mol"))) settings.example = params.get("mol");
      else bad("mol");
    } else if (params.has("a")) {
      const mol = params.get("a") === "" && !params.get("b") ? { atoms: [], bonds: [] } : parseMolecule(params.get("a"), params.get("b") ?? "");
      if (mol) Object.assign(settings, { example: null, mol });
      else bad("a");
    } else if (params.has("b")) bad("b");
  } else if (scene === "balance") {
    if (params.has("eq")) {
      try {
        parseEquation(params.get("eq"));
        Object.assign(settings, { reaction: null, own: params.get("eq") });
      } catch {
        bad("eq");
      }
    } else if (params.has("r")) {
      if (getReaction(params.get("r"))) settings.reaction = params.get("r");
      else bad("r");
    }
    if (params.has("k")) {
      const { left, right } = parseEquation(settings.own ?? getReaction(settings.reaction).text);
      const list = params.get("k").split(".");
      if (!invalid.length && list.length === left.length + right.length && list.every((x) => /^[1-9]\d?$/.test(x) && Number(x) <= MAX_COEFFICIENT)) settings.coefficients = list.map(Number);
      else bad("k");
    }
  } else if (scene === "ph") {
    if (params.has("sample")) isSample(params.get("sample")) ? (settings.sample = params.get("sample")) : bad("sample");
    if (params.has("i")) isIndicator(params.get("i")) ? (settings.indicator = params.get("i")) : bad("i");
  } else if (scene === "rate" && params.has("cat")) params.get("cat") === "1" ? (settings.catalyst = true) : bad("cat");
  return { scene, settings, invalid, plain: false };
}

/** The hash for a scene and its settings; "" for the state the page starts in. */
export function formatHash(scene, settings) {
  const base = defaultSettings(scene);
  const parts = [`s=${scene}`];
  if (scene === "build") {
    if (settings.example === null) parts.push(...formatMolecule(settings.mol));
    else if (settings.example !== base.example) parts.push(`mol=${settings.example}`);
  } else if (scene === "balance") {
    if (settings.own !== null) parts.push(`eq=${encodeURIComponent(settings.own)}`);
    else if (settings.reaction !== base.reaction) parts.push(`r=${settings.reaction}`);
    if (settings.coefficients?.some((n) => n !== 1)) parts.push(`k=${settings.coefficients.join(".")}`);
  } else if (scene === "ph") {
    if (settings.sample !== base.sample) parts.push(`sample=${settings.sample}`);
    if (settings.indicator !== base.indicator) parts.push(`i=${settings.indicator}`);
  } else if (scene === "rate" && settings.catalyst) parts.push("cat=1");
  for (const key of Object.keys(SLIDERS[scene])) if (settings[key] !== base[key]) parts.push(`${key}=${settings[key]}`);
  return parts.length === 1 && scene === DEFAULT_SCENE ? "" : `#${parts.join("&")}`;
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
