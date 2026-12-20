// Filtering, searching and sorting the gallery. Pure: no DOM, no storage.
import { IMAGES, INSTRUMENTS, TYPES } from "./images.js?v=3a2698969e";

export const MAX_QUERY = 80;
export const YEARS = Object.freeze([...new Set(IMAGES.map((x) => Number(x.date.slice(0, 4))))].sort((a, b) => a - b));
// Instruments that appear in at least one image (the filter offers only these).
export const USED_INSTRUMENTS = Object.freeze(INSTRUMENTS.filter((i) => IMAGES.some((x) => x.instruments.includes(i))));
export const yearOf = (image) => Number(image.date.slice(0, 4));

/** Lower case, accents removed, whitespace collapsed: "Hästhuvud  Ö" -> "hasthuvud o". */
export function fold(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Type names in both languages, so a search for "nebulosa" or "galaxy" finds the right images.
export const TYPE_WORDS = Object.freeze({
  galaxy: "galaxy galaxies galax galaxer",
  nebula: "nebula nebulae nebulosa nebulosor star-forming stjarnbildning",
  solar: "planet solar system solsystemet",
  stellar: "star stellar death supernova stjarna stjarndod",
  deepfield: "deep field djupfalt early universe tidiga universum",
  exoplanet: "exoplanet exoplaneter planetary system disc disk skiva",
});

const HAYSTACK = new Map(
  IMAGES.map((x) => [x.id, fold([x.id, x.esaTitle, x.en.title, x.en.caption, x.en.text, x.sv.title, x.sv.caption, x.sv.text, x.instruments.join(" "), x.date, TYPE_WORDS[x.type]].join(" "))]),
);

/** Does the image contain every word of the query (folded, both languages)? Empty matches all. */
export function matchesQuery(image, query) {
  const words = fold(String(query ?? "").slice(0, MAX_QUERY)).split(" ").filter(Boolean);
  const hay = HAYSTACK.get(image.id) ?? "";
  return words.every((word) => hay.includes(word));
}

/** Newest first ("desc") or oldest first ("asc"); ties keep a stable order by id. */
export function sortImages(list, sort = "desc") {
  const dir = sort === "asc" ? 1 : -1;
  return [...list].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -dir : dir));
}

/** The visible images for a state { type, ins, y, q, sort }. */
export function filterImages(state, images = IMAGES) {
  const s = state ?? {};
  const list = images.filter(
    (x) =>
      (!s.type || s.type === "all" || (TYPES.includes(s.type) && x.type === s.type)) &&
      (!s.ins || s.ins === "all" || x.instruments.includes(s.ins)) &&
      (!s.y || yearOf(x) === Number(s.y)) &&
      matchesQuery(x, s.q),
  );
  return sortImages(list, s.sort);
}

/** The images grouped by year, oldest year first, each year oldest image first (for the timeline). */
export function byYear(images = IMAGES) {
  return YEARS.map((year) => ({ year, images: sortImages(images.filter((x) => yearOf(x) === year), "asc") })).filter((g) => g.images.length);
}

/** The next/previous id in a list, wrapping around; null when the id is not in the list. */
export function neighbour(ids, id, step) {
  const i = ids.indexOf(id);
  if (i < 0 || !ids.length) return null;
  return ids[(i + step + ids.length) % ids.length];
}

/** Total bytes of all image files (thumbnails + large). */
export const imageBytes = (images = IMAGES) => images.reduce((sum, x) => sum + x.thumb[2] + x.large[2], 0);
