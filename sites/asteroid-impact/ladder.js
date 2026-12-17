// The energy ladder: this impact's energy among reference events, on a logarithmic scale. Only
// energies with a published source are listed; where the sources give a range, the range is kept.
// Energies in megatons of TNT (1 Mt = 4.184 × 10¹⁵ J). Pure, no DOM.
import { C } from "./physics.js?v=97cab7d1bb";

/**
 * Reference events, by energy:
 * - Hiroshima: 15 kt, the best estimate in Malik (1985), LA-8819.
 * - Chelyabinsk 2013: 500 ± 100 kt (Brown et al. 2013, Nature 503).
 * - Tunguska 1908: 3–5 Mt (Boslough & Crawford 2008) to 10–20 Mt (NASA Ames workshop 2018).
 * - Mount St. Helens, 18 May 1980: 24 Mt of thermal energy, about 7 Mt of it in the lateral blast
 *   (USGS Fact Sheet 036-00, 2000; Kieffer 1981, Nature 291).
 * - Tsar Bomba, 30 October 1961, the largest nuclear test: 50 Mt by Soviet measurements; US
 *   estimates at the time were 55–60 Mt (Atomic Heritage Foundation / National Museum of Nuclear
 *   Science & History).
 * - Chicxulub, 66 million years ago: about 10²³ J (Morgan et al. 2022, Nature Reviews Earth &
 *   Environment 3).
 */
export const REFERENCES = Object.freeze(
  [
    { id: "hiroshima", low: 0.015, high: 0.015, sources: ["malik1985"] },
    { id: "chelyabinsk", low: 0.4, high: 0.6, sources: ["brown2013"] },
    { id: "tunguska", low: 3, high: 20, sources: ["boslough2008", "nasaTunguska"] },
    { id: "stHelens", low: 24, high: 24, sources: ["usgsStHelens"] },
    { id: "tsar", low: 50, high: 60, sources: ["ahfTsar"] },
    { id: "chicxulub", low: 1e23 / C.JPerMt, high: 1e23 / C.JPerMt, sources: ["morgan2022"] },
  ].map((r) => Object.freeze({ ...r, sources: Object.freeze(r.sources) })),
);

/** The scale: from 10¹⁰ J (about 2 t of TNT) to 10²⁶ J, beyond the largest impact on the page. */
export const LADDER_MIN_J = 1e10;
export const LADDER_MAX_J = 1e26;

/** Position (0 left – 1 right) of an energy in joules on the logarithmic scale. */
export function ladderPos(joules) {
  if (!(joules > 0)) return 0;
  const x = (Math.log10(joules) - Math.log10(LADDER_MIN_J)) / (Math.log10(LADDER_MAX_J) - Math.log10(LADDER_MIN_J));
  return Math.min(1, Math.max(0, x));
}

/**
 * The rows of the ladder for an impact of `energyMt`, lowest energy first:
 *   { id ("this" for the impact), low, high (Mt), from, to (positions 0–1), sources }
 * Events are ordered by the geometric middle of their range.
 */
export function ladderRows(energyMt) {
  const mid = (r) => Math.sqrt(r.low * r.high);
  const rows = REFERENCES.map((r) => ({ ...r, from: ladderPos(r.low * C.JPerMt), to: ladderPos(r.high * C.JPerMt) }));
  if (energyMt > 0) rows.push({ id: "this", low: energyMt, high: energyMt, from: ladderPos(energyMt * C.JPerMt), to: ladderPos(energyMt * C.JPerMt), sources: [] });
  return rows.sort((a, b) => mid(a) - mid(b) || (a.id === "this" ? 1 : -1));
}
