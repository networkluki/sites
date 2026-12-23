// Elements. The atomic weights are IUPAC/CIAAW standard atomic weights, abridged to at most five
// digits. Elements without a standard atomic weight (technetium, radon, ...) are left out.
const WEIGHTS =
  "H:1.008 He:4.0026 Li:6.94 Be:9.0122 B:10.81 C:12.011 N:14.007 O:15.999 F:18.998 Ne:20.18 Na:22.99 Mg:24.305 " +
  "Al:26.982 Si:28.085 P:30.974 S:32.06 Cl:35.45 Ar:39.95 K:39.098 Ca:40.078 Sc:44.956 Ti:47.867 V:50.942 " +
  "Cr:51.996 Mn:54.938 Fe:55.845 Co:58.933 Ni:58.693 Cu:63.546 Zn:65.38 Ga:69.723 Ge:72.63 As:74.922 Se:78.971 " +
  "Br:79.904 Kr:83.798 Rb:85.468 Sr:87.62 Y:88.906 Zr:91.222 Nb:92.906 Mo:95.95 Ru:101.07 Rh:102.91 Pd:106.42 " +
  "Ag:107.87 Cd:112.41 In:114.82 Sn:118.71 Sb:121.76 Te:127.6 I:126.9 Xe:131.29 Cs:132.91 Ba:137.33 La:138.91 " +
  "Ce:140.12 Pr:140.91 Nd:144.24 Sm:150.36 Eu:151.96 Gd:157.25 Tb:158.93 Dy:162.5 Ho:164.93 Er:167.26 Tm:168.93 " +
  "Yb:173.05 Lu:174.97 Hf:178.49 Ta:180.95 W:183.84 Re:186.21 Os:190.23 Ir:192.22 Pt:195.08 Au:196.97 Hg:200.59 " +
  "Tl:204.38 Pb:207.2 Bi:208.98 Th:232.04 Pa:231.04 U:238.03";
export const WEIGHT = Object.freeze(Object.fromEntries(WEIGHTS.split(" ").map((pair) => pair.split(":")).map(([el, w]) => [el, Number(w)])));
export const isElement = (symbol) => typeof symbol === "string" && Object.hasOwn(WEIGHT, symbol);

// The atoms of the molecule builder: valences (allowed sums of bond orders), outer electrons,
// covalent radius in Å (rounded, for the 3D view), colours (the usual model-kit colours) and names.
const part = (valences, outer, radius, fill, ink, en, sv, metal = false) => Object.freeze({ valences: Object.freeze(valences), outer, radius, fill, ink, en, sv, metal });
export const PARTS = Object.freeze({
  H: part([1], 1, 0.31, "#f4f4f6", "#14161f", "hydrogen", "väte"),
  C: part([4], 4, 0.76, "#4a4f5c", "#ffffff", "carbon", "kol"),
  N: part([3], 5, 0.71, "#3563e0", "#ffffff", "nitrogen", "kväve"),
  O: part([2], 6, 0.66, "#d4271e", "#ffffff", "oxygen", "syre"),
  F: part([1], 7, 0.57, "#9fe06a", "#14161f", "fluorine", "fluor"),
  Na: part([1], 1, 1.66, "#8f52cc", "#ffffff", "sodium", "natrium", true),
  Mg: part([2], 2, 1.41, "#1f7a1f", "#ffffff", "magnesium", "magnesium", true),
  Si: part([4], 4, 1.11, "#c9a27a", "#14161f", "silicon", "kisel"),
  P: part([3, 5], 5, 1.07, "#ff9a1f", "#14161f", "phosphorus", "fosfor"),
  S: part([2, 4, 6], 6, 1.05, "#ffd93b", "#14161f", "sulfur", "svavel"),
  Cl: part([1], 7, 1.02, "#35c94a", "#14161f", "chlorine", "klor"),
  K: part([1], 1, 2.03, "#b38be0", "#14161f", "potassium", "kalium", true),
  Ca: part([2], 2, 1.76, "#7be07b", "#14161f", "calcium", "kalcium", true),
  Br: part([1], 7, 1.2, "#a5402a", "#ffffff", "bromine", "brom"),
  I: part([1], 7, 1.39, "#a13bb5", "#ffffff", "iodine", "jod"),
});
export const PALETTE = Object.freeze(["H", "C", "N", "O", "F", "Na", "P", "S", "Cl"]); // buttons
export const MORE_PARTS = Object.freeze(["Mg", "Si", "K", "Ca", "Br", "I"]); // in a menu
export const isPart = (symbol) => typeof symbol === "string" && Object.hasOwn(PARTS, symbol);

/** Molar mass in g/mol of { element: count }. */
export function molarMass(counts) {
  let sum = 0;
  for (const [el, n] of Object.entries(counts)) sum += WEIGHT[el] * n;
  return sum;
}
