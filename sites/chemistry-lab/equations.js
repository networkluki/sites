// Chemical equations: a strict parser, an exact checker and a solver. All arithmetic is with whole
// numbers (BigInt), so there is no rounding. Pure.
import { isElement } from "./elements.js?v=40013b9cc0";

export const MAX_TEXT = 160;
export const MAX_SPECIES = 8;
export const MAX_COEFFICIENT = 99;
const MAX_COUNT = 999;

export class EquationError extends Error {
  constructor(code, part = "") {
    super(code);
    this.code = code;
    this.part = String(part).slice(0, 24);
  }
}

/** { element: count } of a formula such as "Ca(OH)2" or "CuSO4·5H2O". Throws EquationError. */
export function parseFormula(text) {
  if (typeof text !== "string" || !text || text.length > 40) throw new EquationError("formula", text);
  const total = {};
  for (const [index, piece] of text.split(/[·*]/).entries()) {
    let at = 0;
    const number = (fallback = 1) => {
      const m = /^\d+/.exec(piece.slice(at));
      if (!m) return fallback;
      at += m[0].length;
      const n = Number(m[0]);
      if (m[0][0] === "0" || n > MAX_COUNT) throw new EquationError("number", m[0]);
      return n;
    };
    const group = (depth) => {
      const counts = {};
      while (at < piece.length) {
        const c = piece[at];
        if (c === ")") break;
        let part;
        if (c === "(") {
          if (depth === 3) throw new EquationError("brackets", text);
          at += 1;
          part = group(depth + 1);
          if (piece[at] !== ")") throw new EquationError("brackets", text);
          at += 1;
        } else {
          const m = /^[A-Z][a-z]?/.exec(piece.slice(at));
          if (!m) throw new EquationError("character", c);
          if (!isElement(m[0])) throw new EquationError("element", m[0]);
          at += m[0].length;
          part = { [m[0]]: 1 };
        }
        const n = number();
        for (const [el, k] of Object.entries(part)) counts[el] = (counts[el] ?? 0) + k * n;
      }
      if (!Object.keys(counts).length) throw new EquationError(piece[at] === ")" && depth === 0 ? "brackets" : "formula", text);
      return counts;
    };
    const factor = index > 0 ? number() : 1; // "·5H2O"
    const counts = group(0);
    if (at !== piece.length) throw new EquationError("brackets", text);
    for (const [el, k] of Object.entries(counts)) {
      total[el] = (total[el] ?? 0) + k * factor;
      if (total[el] > MAX_COUNT) throw new EquationError("number", total[el]);
    }
  }
  return total;
}

/**
 * Reads "2 H2 + O2 -> 2 H2O": { left, right }, lists of { formula, counts, n }. Arrows: -> => → or =.
 * State symbols (s) (l) (g) (aq) are allowed and left out. Throws EquationError.
 */
export function parseEquation(text) {
  if (typeof text !== "string" || !text.trim()) throw new EquationError("empty");
  if (text.length > MAX_TEXT) throw new EquationError("long");
  const plain = text.replace(/[₀-₉]/g, (d) => String(d.charCodeAt(0) - 0x2080));
  const sides = plain.split(/->|=>|→|=/);
  if (sides.length !== 2) throw new EquationError("arrow");
  const [left, right] = sides.map((side) =>
    side.split("+").map((part) => {
      const m = /^\s*(\d{1,3})?\s*([^\s\d][^\s]*?)(\((?:s|l|g|aq)\))?\s*$/.exec(part);
      if (!m) throw new EquationError(part.trim() ? "formula" : "missing", part.trim());
      const n = m[1] ? Number(m[1]) : 1;
      if (n < 1 || n > MAX_COEFFICIENT || m[1]?.[0] === "0") throw new EquationError("number", m[1]);
      return { formula: m[2], counts: parseFormula(m[2]), n };
    }),
  );
  if (left.length + right.length > MAX_SPECIES) throw new EquationError("many");
  const names = [...left, ...right].map((s) => s.formula);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice) throw new EquationError("twice", twice);
  return { left, right };
}

const gcd = (a, b) => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y) [x, y] = [y, x % y];
  return x;
};
export const elementsOf = ({ left, right }) => [...new Set([...left, ...right].flatMap((s) => Object.keys(s.counts)))].sort();

/** The atoms on both sides for given coefficients: [{ el, left, right }] in alphabetical order. */
export function tally(equation, coefficients) {
  const { left, right } = equation;
  const sum = (side, from, el) => side.reduce((total, s, i) => total + (s.counts[el] ?? 0) * coefficients[from + i], 0);
  return elementsOf(equation).map((el) => ({ el, left: sum(left, 0, el), right: sum(right, left.length, el) }));
}
/** { balanced, minimal, factor }: factor is what all coefficients can be divided by. */
export function check(equation, coefficients) {
  const usable = coefficients.length === equation.left.length + equation.right.length && coefficients.every((n) => Number.isInteger(n) && n >= 1);
  const balanced = usable && tally(equation, coefficients).every((row) => row.left === row.right);
  const factor = usable ? Number(coefficients.reduce((a, b) => gcd(a, BigInt(b)), 0n)) : 1;
  return { balanced, minimal: balanced && factor === 1, factor };
}

/**
 * Balances an equation: { status, coefficients }. "ok": the smallest whole numbers, the only answer.
 * "impossible": no positive numbers do it. "many": more than one independent way; no answer is given.
 * "large": the numbers are above MAX_COEFFICIENT. The matrix of atoms (products negative) is brought
 * to reduced form with fractions; the coefficients are its null space.
 */
export function solve(equation) {
  const species = [...equation.left.map((s) => [s, 1n]), ...equation.right.map((s) => [s, -1n])];
  const width = species.length;
  const rows = elementsOf(equation).map((el) => species.map(([s, sign]) => ({ p: sign * BigInt(s.counts[el] ?? 0), q: 1n })));
  const make = (p, q) => {
    const g = gcd(p, q) || 1n;
    return q < 0n ? { p: -p / g, q: -q / g } : { p: p / g, q: q / g };
  };
  const pivots = [];
  for (let col = 0, at = 0; col < width && at < rows.length; col += 1) {
    const found = rows.findIndex((row, r) => r >= at && row[col].p !== 0n);
    if (found === -1) continue;
    [rows[at], rows[found]] = [rows[found], rows[at]];
    const lead = rows[at][col];
    rows[at] = rows[at].map((x) => make(x.p * lead.q, x.q * lead.p));
    rows.forEach((row, r) => {
      if (r === at || row[col].p === 0n) return;
      const f = row[col];
      rows[r] = row.map((x, c) => make(x.p * f.q * rows[at][c].q - f.p * rows[at][c].p * x.q, x.q * f.q * rows[at][c].q));
    });
    pivots.push(col);
    at += 1;
  }
  const free = Array.from({ length: width }, (_, c) => c).filter((c) => !pivots.includes(c));
  if (free.length === 0) return { status: "impossible", coefficients: null };
  if (free.length > 1) return { status: "many", coefficients: null };
  const answer = Array.from({ length: width }, () => ({ p: 0n, q: 1n }));
  answer[free[0]] = { p: 1n, q: 1n };
  pivots.forEach((col, r) => {
    const x = rows[r][free[0]];
    answer[col] = { p: -x.p, q: x.q };
  });
  if (answer.some((x) => x.p <= 0n)) return { status: "impossible", coefficients: null };
  const common = answer.reduce((m, x) => (m * x.q) / gcd(m, x.q), 1n);
  const whole = answer.map((x) => (x.p * common) / x.q);
  const g = whole.reduce(gcd, 0n);
  const coefficients = whole.map((x) => Number(x / g));
  return coefficients.some((n) => n > MAX_COEFFICIENT) ? { status: "large", coefficients: null } : { status: "ok", coefficients };
}

const SUB = "₀₁₂₃₄₅₆₇₈₉";
/** "Ca(OH)2" with small numbers below the line; a number after "·" stays large. */
export const pretty = (formula) => formula.replace(/([A-Za-z)])(\d+)/g, (_, before, digits) => before + digits.replace(/\d/g, (d) => SUB[d])).replace("*", "·");
/** The equation as text, with coefficients of 1 left out. */
export const equationText = ({ left, right }, coefficients) => {
  const side = (list, from) => list.map((s, i) => `${coefficients[from + i] === 1 ? "" : `${coefficients[from + i]} `}${pretty(s.formula)}`).join(" + ");
  return `${side(left, 0)} → ${side(right, left.length)}`;
};
