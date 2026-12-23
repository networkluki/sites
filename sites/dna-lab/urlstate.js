// The lab's state in the address, for example
//   #v=gene&ex=hbb                       a scene and one of the lab's sequences
//   #v=mutate&dna=ATGGCC…&op=del&at=5&n=2   an own sequence (small letters are introns) and a mutation
//   #v=cross&trait=peas&mother=RrYy&father=rryy&seed=7
// The address is untrusted: every part is checked, and what does not fit is ignored and reported. An
// address without "=" is a link to a place on the page.
import { getExample, DEFAULT_EXAMPLE } from "./examples.js?v=a922cbabc8";
import { MAX_BASES, isSequence } from "./gene.js?v=a922cbabc8";
import { DEFAULT_SCENE, SCENES, SPECS, USES_DNA, defaults, settle, valid } from "./settings.js?v=a922cbabc8";

export const MAX_HASH = MAX_BASES + 400;

function read(spec, raw) {
  if (spec.type === "flag") return raw === "1" ? true : raw === "0" ? false : null;
  if (spec.type === "int") return /^\d{1,4}$/.test(raw) ? valid(spec, Number(raw)) : null;
  return valid(spec, raw);
}
/** Returns { scene, settings, dna, invalid, plain }. dna is null, { example } or { seq }; scene null when there is none to open. */
export function parseHash(hash) {
  const nothing = { scene: null, settings: null, dna: null, invalid: [], plain: false };
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { ...nothing, plain: true };
  if (text.length > MAX_HASH) return { ...nothing, invalid: ["(too long)"] };
  const params = new URLSearchParams(text);
  const scene = params.get("v");
  if (!SCENES.includes(scene)) return { ...nothing, invalid: ["v"] };
  const invalid = [];
  let settings = defaults(scene);
  let dna = null;
  for (const key of new Set(params.keys())) {
    const raw = params.get(key);
    if (key === "v") continue;
    if (Object.hasOwn(SPECS[scene], key)) {
      const value = read(SPECS[scene][key], raw);
      if (value === null) invalid.push(key);
      else settings[key] = value;
    } else if (USES_DNA.includes(scene) && key === "ex" && getExample(raw)) dna ??= { example: raw };
    else if (USES_DNA.includes(scene) && key === "dna" && isSequence(raw)) dna = { seq: raw };
    else invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  }
  const settled = settle(scene, settings);
  for (const key of ["mother", "father"]) if (settled[key] !== settings[key] && params.has(key) && !invalid.includes(key)) invalid.push(key);
  settings = settled;
  return { scene, settings, dna, invalid, plain: false };
}
/** The address of a scene; "" for the state the page starts in. */
export function formatHash(scene, settings, dna) {
  const parts = [`v=${scene}`];
  if (USES_DNA.includes(scene) && dna.example !== DEFAULT_EXAMPLE) parts.push(dna.example ? `ex=${dna.example}` : `dna=${dna.seq}`);
  const base = settle(scene, { ...defaults(scene), ...(settings.trait ? { trait: settings.trait } : {}) });
  for (const [key, spec] of Object.entries(SPECS[scene])) {
    const value = settings[key];
    if (value !== base[key] || (key === "trait" && value !== spec.def)) parts.push(`${key}=${spec.type === "flag" ? Number(value) : value}`);
  }
  return parts.length === 1 && scene === DEFAULT_SCENE ? "" : `#${parts.join("&")}`;
}
/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
