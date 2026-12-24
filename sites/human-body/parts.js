// The body parts and the layers they belong to. Pure data and search; the shapes are in figure.js.
import { FRAME } from "./parts-frame.js?v=6c142c7041";
import { ORGANS } from "./parts-organs.js?v=6c142c7041";

export const LAYERS = Object.freeze(["skeleton", "muscles", "circulation", "breathing", "digestion", "nerves", "urinary", "hormones", "immune", "skin"]);
const words = ([name, does, size, fact]) => Object.freeze({ name, does, size, fact });
const all = [...FRAME, ...ORGANS].map(([id, layer, la, src, en, sv]) => Object.freeze({ id, layer, la, src: Object.freeze(src), en: words(en), sv: words(sv) }));
export const PARTS = Object.freeze(LAYERS.flatMap((layer) => all.filter((p) => p.layer === layer)));
export const PART_IDS = Object.freeze(PARTS.map((p) => p.id));
const byId = new Map(PARTS.map((p) => [p.id, p]));
export const getPart = (id) => byId.get(id) ?? null;
export const isLayer = (id) => LAYERS.includes(id);
export const partsOf = (layer) => PARTS.filter((p) => p.layer === layer);

/** Lower case and without accents, so that "arteria" finds "artería" and "ogat" finds "ögat". */
export const plain = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const haystack = new Map(PARTS.map((p) => [p.id, plain(`${p.en.name} ${p.sv.name} ${p.la}`)]));

/** The parts whose Swedish, English or Latin name holds every word of the query. */
export function searchParts(query, lang) {
  const terms = plain(String(query ?? "").slice(0, 60)).split(/\s+/).filter(Boolean);
  const found = PARTS.filter((p) => terms.every((word) => haystack.get(p.id).includes(word)));
  return terms.length ? found.toSorted((a, b) => a[lang].name.localeCompare(b[lang].name, lang)) : found;
}
