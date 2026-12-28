// Number formatting for both languages. Pure, no DOM.
import { round2 } from "./state.js?v=2d2f7d4d1b";

export function formatter(t) {
  const nf = (n, digits = 0) => new Intl.NumberFormat(t.locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(n);
  return {
    int: (n) => nf(Math.round(n)),
    num: nf,
    /** A distance in km, as metres below 1 km; two significant digits. */
    dist: (km) => (km < 0.995 ? `${nf(round2(km * 1000))}\u00a0${t.units.m}` : `${nf(round2(km), 1)}\u00a0${t.units.km}`),
    area: (km2) => `${nf(round2(km2), km2 < 10 ? 1 : 0)}\u00a0${t.units.km2}`,
    yield: (kt) => (kt >= 1000 ? `${nf(kt / 1000, 2)}\u00a0${t.units.mt}` : `${nf(kt, 1)}\u00a0${t.units.kt}`),
    /** People: two significant digits, never more exact than the model. */
    people: (n) => {
      if (n < 0.5) return "0";
      if (n < 100) return t.fewer;
      return n >= 999500 ? `${nf(round2(n) / 1e6, 1)} ${t.units.million}` : nf(round2(n));
    },
    percent: (share) => {
      const p = share * 100;
      return `${nf(p >= 1 ? round2(p) : Number(p.toPrecision(1)), 3)}\u00a0%`;
    },
    ratio: (r) => nf(r < 10 ? r : round2(r), 1),
  };
}
