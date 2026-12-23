// Pure maths for dating with radioactive decay. Half-lives in years (sources in the page).
export const ISOTOPES = Object.freeze([
  // useful: [youngest, oldest] ages in years for which the method works well, roughly
  Object.freeze({ id: "c14", parent: "C-14", daughter: "N-14", halfLife: 5730, useful: [100, 50000], source: "palomar" }),
  Object.freeze({ id: "k40", parent: "K-40", daughter: "Ar-40", halfLife: 1.25e9, useful: [100000, 4.6e9], source: "usgs-radio" }),
  Object.freeze({ id: "u235", parent: "U-235", daughter: "Pb-207", halfLife: 7.04e8, useful: [1e6, 4.6e9], source: "palomar" }),
  Object.freeze({ id: "u238", parent: "U-238", daughter: "Pb-206", halfLife: 4.468e9, useful: [1e6, 4.6e9], source: "palomar" }),
]);
export const getIsotope = (id) => ISOTOPES.find((x) => x.id === id) ?? null;

/** The share of the parent atoms left after a number of years, from 1 down to 0. */
export const shareLeft = (years, halfLife) => 0.5 ** (Math.max(0, years) / halfLife);
/** The age in years when a share (above 0, at most 1) is left. */
export const ageFromShare = (share, halfLife) => (share > 0 && share <= 1 ? -Math.log2(share) * halfLife : null);
/** Atoms left of a number of atoms at the start. Below one it means that probably none is left. */
export const atomsLeft = (start, years, halfLife) => start * shareLeft(years, halfLife);
/** Is the method useful for this age? "young", "ok" or "old". */
export function usefulness(years, isotope) {
  if (years < isotope.useful[0]) return "young";
  return years > isotope.useful[1] ? "old" : "ok";
}
/** The slider runs over powers of ten: 0–1000 becomes 100 years to 4.6 billion. */
export const SLIDER_MAX = 1000;
const LOW = Math.log10(100);
const HIGH = Math.log10(4.6e9);
export const yearsAtSlider = (value) => Number((10 ** (LOW + ((HIGH - LOW) * Math.min(SLIDER_MAX, Math.max(0, value))) / SLIDER_MAX)).toPrecision(3));
export const sliderAtYears = (years) => Math.round(((Math.log10(Math.min(4.6e9, Math.max(100, years))) - LOW) / (HIGH - LOW)) * SLIDER_MAX);
