// Our own drawings of the runes, as strokes in a box 60 wide and 100 high. Many phones and computers
// have no runic letters in their fonts, so the page never relies on them. The shapes are the plain
// textbook forms; real carvers varied them.
const STEM = "M30 0V100";
const U = "M12 100V0Q48 4 48 40V100";
const TH = "M18 0V100M18 24L44 42V58L18 76";
const R = "M14 100V0L42 14V34L14 48L46 100";
const F = "M14 100V0M14 42Q34 34 36 2M14 66Q50 56 54 2";
const K = "M14 100V0M14 60Q44 50 48 2";
const L = "M22 100V0L48 26";
/** Younger futhark: [long-branch, short-twig]. */
const YOUNG = {
  f: [F, F], u: [U, U], þ: [TH, TH],
  o: [`${STEM}M8 22L52 44M8 48L52 70`, `${STEM}M30 32L52 44M30 58L52 70`],
  r: [R, R], k: [K, K],
  h: [`${STEM}M6 32L54 68M54 32L6 68`, `${STEM}M22 50H38`],
  n: [`${STEM}M8 34L52 62`, `${STEM}M30 46L52 60`],
  i: [STEM, STEM],
  a: [`${STEM}M8 62L52 34`, `${STEM}M8 60L30 46`],
  s: ["M12 0V62L48 38V100", "M30 0V38"],
  t: [`${STEM}M8 22L30 0L52 22`, `${STEM}M8 22L30 0`],
  b: ["M14 0V100M14 0L46 24L14 48L46 74L14 100", "M20 0V100M20 40L46 24M20 66L46 50"],
  m: [`${STEM}M8 0Q8 44 30 44Q52 44 52 0`, "M30 14V100M30 4V14"],
  l: [L, L],
  R: [`${STEM}M8 100Q8 56 30 56Q52 56 52 100`, "M30 62V100"],
  e: [`${STEM}`, `${STEM}`], g: [K, K], y: [U, U],
};
// Points on dotted runes, and the knob of the short-twig m and h: [x, y].
const DOTS = { e: [30, 50], g: [32, 22], y: [30, 60] };
const OLD = {
  f: F, u: U, þ: TH, a: "M16 100V0M16 4L46 26M16 34L46 56", r: R, k: "M44 24L18 50L44 76", g: "M6 4L54 96M54 4L6 96",
  w: "M16 100V0L46 24L16 50", h: "M10 0V100M50 0V100M10 34L50 66", n: `${STEM}M8 34L52 62`, i: STEM,
  j: "M30 18L12 36L30 54M30 46L48 64L30 82", ï: "M30 0V100M30 0L50 22M30 100L10 78", p: "M12 0V100M12 0L32 22L50 4M12 100L32 78L50 96",
  z: `${STEM}M6 0L30 40L54 0`, s: "M46 4L14 30L46 54L14 78L46 98", t: `${STEM}M8 22L30 0L52 22`, b: "M14 0V100M14 0L46 24L14 48L46 74L14 100",
  e: "M8 100V0L30 26L52 0V100", m: "M8 100V0L52 48M52 100V0L8 48", l: L, ŋ: "M30 26L52 50L30 74L8 50Z", d: "M8 0V100L52 0V100L8 0", o: "M6 100L48 38L30 6L12 38L54 100",
};
const NS = "http://www.w3.org/2000/svg";
/** Strokes and point of one rune, or null. */
export function strokes(id, style = "long") {
  if (style === "elder") return Object.hasOwn(OLD, id) ? { d: OLD[id], dot: null } : null;
  if (!Object.hasOwn(YOUNG, id)) return null;
  const twig = style === "short";
  return { d: YOUNG[id][twig ? 1 : 0], dot: DOTS[id] ?? (twig && id === "h" ? [30, 50] : twig && id === "m" ? [30, 8] : null) };
}
/** One rune as an SVG element; hidden from screen readers, which get the letters instead. */
export function glyph(id, style) {
  const s = strokes(id, style);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "-4 -6 68 112");
  svg.setAttribute("class", "rune");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  if (!s) return svg;
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", s.d);
  svg.append(path);
  if (s.dot) {
    const dot = document.createElementNS(NS, "circle");
    dot.setAttribute("cx", s.dot[0]);
    dot.setAttribute("cy", s.dot[1]);
    dot.setAttribute("r", "8");
    svg.append(dot);
  }
  return svg;
}
