// Filtering, searching, sorting and the to-scale comparison. Pure: no DOM, no storage.
import { SPECIES, nameOf } from "./species.js?v=79f08a5021";

export const MAX_QUERY = 80;
export const MAX_COMPARE = 3;
export const PERSON_CM = 180;

/** Lower case, accents removed, whitespace collapsed: "Äskulapsnok  Ö" -> "askulapsnok o". */
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Group words people may search for, mostly for species that have no established Swedish name.
const ALIASES = Object.freeze({
  "naja-naja": "kobra", "naja-nigricollis": "kobra", "dendroaspis-angusticeps": "grön mamba", "bungarus-caeruleus": "krait",
  "crotalus-adamanteus": "skallerorm diamantskallerorm", "crotalus-atrox": "skallerorm diamantskallerorm", "crotalus-cerastes": "sidvindare rattlesnake",
  "micrurus-fulvius": "korallorm", "bothrops-asper": "lansorm", "bothriechis-schlegelii": "palmhuggorm", "hydrophis-platurus": "havsorm tvåfärgad havsorm",
  "laticauda-colubrina": "havsorm banded sea krait", "natrix-natrix": "snok", "malpolon-monspessulanus": "montpelliersnok", "malayopython-reticulatus": "pytonorm", "python-bivittatus": "pytonorm",
  "python-regius": "pytonorm royal python", "morelia-spilota": "pytonorm", "morelia-viridis": "pytonorm", "thamnophis-sirtalis": "strumpebandssnok", "heterodon-platirhinos": "svinsnok hognose",
  "dasypeltis-scabra": "äggsnok", "chrysopelea-paradisi": "paradissnok flygorm flying snake", "indotyphlops-braminus": "maskorm flowerpot snake", "acrochordus-javanicus": "vårtorm",
});

const HAYSTACK = new Map(SPECIES.map((x) => [x.id, fold([x.sci, x.en.name, x.sv.name ?? "", ALIASES[x.id] ?? ""].join(" | "))]));

/** Does the species' Swedish, English or scientific name contain every word of the query? */
export function matchesQuery(species, query) {
  const words = fold(String(query ?? "").slice(0, MAX_QUERY)).split(" ").filter(Boolean);
  const hay = HAYSTACK.get(species.id) ?? "";
  return words.every((word) => hay.includes(word));
}

/** By name in the page's language ("name"), or by greatest length ("long", "short"). */
export function sortSpecies(list, sort = "name", lang = "en") {
  const byName = (a, b) => nameOf(a, lang).localeCompare(nameOf(b, lang), lang === "sv" ? "sv" : "en");
  const dir = sort === "long" ? -1 : 1;
  return [...list].sort((a, b) => (sort === "long" || sort === "short" ? dir * (a.length.max - b.length.max) || byName(a, b) : byName(a, b)));
}

const passes = (wanted, value) => !wanted || wanted === "all" || (Array.isArray(value) ? value.includes(wanted) : value === wanted);

/** The visible species for a state { status, region, family, q, sort }. */
export function filterSpecies(state, lang = "en", species = SPECIES) {
  const s = state ?? {};
  return sortSpecies(species.filter((x) => passes(s.status, x.status) && passes(s.region, x.regions) && passes(s.family, x.family) && matchesQuery(x, s.q)), s.sort, lang);
}

/** The next/previous id in a list, wrapping around; null when the id is not in the list. */
export function neighbour(ids, id, step) {
  const i = ids.indexOf(id);
  if (i < 0 || !ids.length) return null;
  return ids[(i + step + ids.length) % ids.length];
}

/**
 * Lengths to scale: the axis is whole metres and always holds the longest snake and the person.
 * Returns { metres, person, bars: [{ id, typical, max }] } with shares of the axis (0–1).
 */
export function scaleBars(list, person = PERSON_CM) {
  const longest = Math.max(person, ...list.map((x) => x.length.max));
  const axis = Math.ceil(longest / 100) * 100;
  return { metres: axis / 100, person: person / axis, bars: list.map((x) => ({ id: x.id, typical: x.length.to / axis, max: x.length.max / axis })) };
}

/** Adds an id to the comparison: no duplicates, at most MAX_COMPARE (the last one is replaced). */
export function addToCompare(ids, id) {
  if (ids.includes(id)) return [...ids];
  return ids.length < MAX_COMPARE ? [...ids, id] : [...ids.slice(0, MAX_COMPARE - 1), id];
}
