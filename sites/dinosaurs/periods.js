// The time scale of the International Commission on Stratigraphy, chart version 2026-06, in millions of
// years. Limits: [start, uncertainty as printed or null]. The colours are the ones of the chart.
export const CHART = "2026-06";
export const PERIODS = Object.freeze([
  { id: "permian", from: 298.9, to: 251.902, colour: "#F04028", mesozoic: false },
  { id: "triassic", from: 251.902, to: 201.4, colour: "#812B92", mesozoic: true },
  { id: "jurassic", from: 201.4, to: 143.1, colour: "#34B2C9", mesozoic: true },
  { id: "cretaceous", from: 143.1, to: 66, colour: "#7FC64E", mesozoic: true },
  { id: "after", from: 66, to: 0, colour: "#F9E04B", mesozoic: false },
].map(Object.freeze));
export const EPOCHS = Object.freeze([
  { id: "t1", period: "triassic", from: 251.902, to: 247 },
  { id: "t2", period: "triassic", from: 247, to: 237 },
  { id: "t3", period: "triassic", from: 237, to: 201.4 },
  { id: "j1", period: "jurassic", from: 201.4, to: 174.7 },
  { id: "j2", period: "jurassic", from: 174.7, to: 161.5 },
  { id: "j3", period: "jurassic", from: 161.5, to: 143.1 },
  { id: "k1", period: "cretaceous", from: 143.1, to: 100.5 },
  { id: "k2", period: "cretaceous", from: 100.5, to: 66 },
].map(Object.freeze));
export const END = 66; // the end of the Cretaceous

/** The periods a range [oldest, youngest] touches, oldest first. A range that only meets a limit does not count. */
export function periodsOf([oldest, youngest]) {
  const found = PERIODS.filter((p) => oldest > p.to && youngest < p.from);
  return found.length ? found : PERIODS.filter((p) => oldest <= p.from && oldest >= p.to).slice(0, 1);
}
export const epochsOf = ([oldest, youngest]) => EPOCHS.filter((e) => oldest > e.to && youngest < e.from);

/**
 * How two ranges lie in time: { together, overlap, gap }. overlap and gap are in millions of years.
 * "Together" means that the ranges share time; whether two animals met also depends on the place.
 */
export function compareAges(a, b) {
  const overlap = Math.min(a[0], b[0]) - Math.max(a[1], b[1]);
  return overlap > 0 || (overlap === 0 && (a[0] === a[1] || b[0] === b[1])) ? { together: true, overlap: Math.max(0, overlap), gap: 0 } : { together: false, overlap: 0, gap: -overlap };
}
/** The time between the younger animal and us, beside the time between the two animals. */
export function nearerToUs(a, b) {
  const { gap } = compareAges(a, b);
  const [older, younger] = a[1] >= b[1] ? [a, b] : [b, a];
  return { gap, toUs: [younger[1], younger[0]], olderEnds: older[1], nearer: gap > younger[0] ? "us" : gap < younger[1] ? "each" : "unclear" };
}
