// Small constructors for the species lists, so each record is complete and frozen. Pure.

/** Art parameters: pattern type, body colour, pattern colour and options (accent, shape, bg, ...). */
export const a = (pattern, body, mark, options = {}) => Object.freeze({ pattern, body, mark, accent: mark, shape: "normal", bg: "field", ...options });

/** One species. `iucn` only when the category and its year were seen in a source. */
export function s(id, sci, family, status, regions, length, repro, activity, art, src, en, sv, iucn = null) {
  return Object.freeze({
    id, sci, family, status, repro, activity, art,
    regions: Object.freeze(regions),
    length: Object.freeze({ from: length[0], to: length[1], max: length[2] }),
    src: Object.freeze(src),
    en: Object.freeze(en),
    sv: Object.freeze(sv),
    iucn: iucn ? Object.freeze(iucn) : null,
  });
}
