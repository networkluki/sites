// Balancing equations: a pair of scales with the atoms of both sides, and buttons for the numbers.
import { GRID, INK, MUTED, SERIES, clear, disc, line, text } from "./draw.js?v=40013b9cc0";
import { $, h } from "./dom.js?v=40013b9cc0";
import { PARTS, WEIGHT } from "./elements.js?v=40013b9cc0";
import { MAX_COEFFICIENT, EquationError, check, equationText, parseEquation, pretty, solve, tally } from "./equations.js?v=40013b9cc0";
import { fill, fixed } from "./format.js?v=40013b9cc0";
import { REACTIONS, getReaction } from "./reactions.js?v=40013b9cc0";

const OTHER = Object.freeze({ fill: "#8f9bb8", ink: "#14161f" }); // elements that have no colour in the builder
const MORE = Object.freeze({ Fe: { fill: "#d0672a", ink: "#14161f" }, Cu: { fill: "#c98055", ink: "#14161f" }, Zn: { fill: "#8a8fbf", ink: "#14161f" }, Al: { fill: "#c3b0b0", ink: "#14161f" }, Ag: { fill: "#d5d8e0", ink: "#14161f" } });
const look3 = (el) => PARTS[el] ?? MORE[el] ?? OTHER;

export function make({ reaction, own, coefficients }) {
  const equation = parseEquation(own ?? getReaction(reaction).text);
  const size = equation.left.length + equation.right.length;
  return { reaction, own, equation, coefficients: coefficients ?? new Array(size).fill(1), shown: false, error: null };
}
export const settingsOf = ({ reaction, own, coefficients }) => ({ reaction, own, coefficients });

/** Takes an equation written by the visitor. Returns false when it cannot be read. */
export function useOwn(world, words) {
  try {
    parseEquation(words);
  } catch (error) {
    if (!(error instanceof EquationError)) throw error;
    world.error = { code: error.code, part: error.part };
    return false;
  }
  Object.assign(world, make({ reaction: null, own: words.trim(), coefficients: null }));
  return true;
}
export function solved({ world }) {
  const { minimal } = check(world.equation, world.coefficients);
  if (!minimal || world.shown) return [];
  if (world.reaction === "propane") return ["propane"];
  return world.own && world.coefficients.length >= 3 && world.coefficients.some((n) => n > 1) ? ["own"] : [];
}
/** Sum of the masses of the atoms on both sides. */
const weights = (rows) => rows.reduce(([l, r], { el, left, right }) => [l + left * WEIGHT[el], r + right * WEIGHT[el]], [0, 0]);

export function look({ world, t, lang }) {
  const words = t.balance;
  const { equation, coefficients } = world;
  if (world.error) return [words.cannot, fill(words.errors[world.error.code] ?? words.errors.formula, { part: world.error.part || "–", max: MAX_COEFFICIENT })];
  const { balanced, minimal, factor } = check(equation, coefficients);
  const note = world.reaction ? getReaction(world.reaction)[lang].note : "";
  if (minimal) return [words.done, note];
  if (balanced) return [words.halfDone, fill(words.divide, { n: factor })];
  if (world.own) {
    const { status } = solve(equation);
    if (status !== "ok") return [words.noAnswer, words.status[status]];
  }
  const wrong = tally(equation, coefficients).filter((r) => r.left !== r.right);
  return [words.unbalanced, wrong.map((r) => `${r.el} ${r.left} ≠ ${r.right}`).join(", ")];
}
export function summary(s) {
  const [lead, words] = look(s);
  return `${equationText(s.world.equation, s.world.coefficients)}. ${lead} ${words}`;
}
export function readings({ world, t, lang }) {
  const rows = tally(world.equation, world.coefficients);
  const [l, r] = weights(rows);
  return [
    ["equation", equationText(world.equation, world.coefficients)],
    ["leftMass", `${fixed(l, lang, 2)} g`],
    ["rightMass", `${fixed(r, lang, 2)} g`],
    ["atomsBoth", `${rows.reduce((n, x) => n + x.left, 0)} / ${rows.reduce((n, x) => n + x.right, 0)}`],
    ["state", check(world.equation, world.coefficients).minimal ? t.balance.done : t.balance.unbalancedShort],
  ];
}
export const table = ({ world, t }) => ({
  caption: t.balance.tableCaption,
  head: [t.balance.element, t.balance.left, t.balance.right, t.balance.equal],
  rows: tally(world.equation, world.coefficients).map((r) => [r.el, String(r.left), String(r.right), r.left === r.right ? `✓ ${t.yes}` : `✗ ${t.no}`]),
});

// --- Drawing ---------------------------------------------------------------------------------------------------

export function draw(c, { world, t }) {
  const { ctx, w, h } = c;
  clear(c);
  const rows = tally(world.equation, world.coefficients);
  const [l, r] = weights(rows);
  const tilt = Math.abs(l - r) < 1e-6 ? 0 : Math.max(-0.14, Math.min(0.14, ((r - l) / Math.max(l, r)) * 0.4));
  const [px, py] = [w / 2, Math.max(26, h * 0.12)];
  const arm = w * 0.26;
  const base = h - 10;
  line(ctx, [[px, py], [px, base]], "#5a648c", 5);
  line(ctx, [[px - w * 0.1, base], [px + w * 0.1, base]], "#5a648c", 6);
  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    const end = [px + sign * arm * Math.cos(tilt), py + sign * arm * Math.sin(tilt)];
    line(ctx, [[px, py], end], "#c8cde0", 5);
    const half = Math.min(w * 0.23, w / 2 - 6);
    const pan = Math.min(base - 16, end[1] + h * 0.66);
    line(ctx, [[end[0] - half, pan], end, [end[0] + half, pan]], "#5a648c", 1.5);
    line(ctx, [[end[0] - half, pan], [end[0] + half, pan]], INK, 4);
    // The atoms, sorted by element, as large as there is room for.
    const atoms = rows.flatMap((row) => new Array(Math.min(400, row[side])).fill(row.el));
    let radius = 13;
    const across = () => Math.max(1, Math.floor((half * 2 - 4) / (radius * 2.08)));
    const roomUp = pan - 4 - end[1] - 20;
    while (radius > 1.6 && Math.ceil(atoms.length / across()) * radius * 2.08 > roomUp) radius *= 0.94;
    const n = across();
    atoms.forEach((el, i) => {
      const row = Math.floor(i / n);
      const inRow = Math.min(n, atoms.length - row * n);
      const x = end[0] + ((i % n) - (inRow - 1) / 2) * radius * 2.08;
      const y = pan - 4 - radius - row * radius * 2.08;
      const style = look3(el);
      disc(ctx, x, y, radius, style.fill, "#0b1022", 1);
      if (radius >= 6) text(ctx, el, x, y + 0.5, { size: Math.max(8, radius * (el.length > 1 ? 0.95 : 1.15)), weight: 700, colour: style.ink, align: "center" });
    });
    text(ctx, t.balance[side], end[0], Math.min(base, pan + 13), { size: 12, colour: MUTED, align: "center" });
  }
  disc(ctx, px, py, 6, tilt === 0 ? "#7fe0a3" : "#ffb48a");
}
/** Atom by atom: bars to the left and to the right of the middle. */
export function drawSide(c, { world, t }) {
  const { ctx, w, h } = c;
  clear(c);
  const rows = tally(world.equation, world.coefficients);
  const most = Math.max(...rows.map((r) => Math.max(r.left, r.right)));
  const top = 24;
  const step = Math.min(34, (h - top - 6) / rows.length);
  text(ctx, t.balance.left, w / 2 - 24, 12, { size: 12, weight: 600, align: "right" });
  text(ctx, t.balance.right, w / 2 + 24, 12, { size: 12, weight: 600 });
  const reach = w / 2 - 62;
  rows.forEach((row, i) => {
    const y = top + (i + 0.5) * step;
    const same = row.left === row.right;
    const tall = Math.min(14, step * 0.6);
    ctx.fillStyle = GRID;
    ctx.fillRect(6, y + step / 2, w - 12, 1);
    for (const [n, sign] of [[row.left, -1], [row.right, 1]]) {
      const size = (n / most) * reach;
      ctx.fillStyle = same ? SERIES[2] : SERIES[1];
      ctx.fillRect(sign < 0 ? w / 2 - 20 - size : w / 2 + 20, y - tall / 2, size, tall);
      text(ctx, String(n), w / 2 + sign * (26 + size), y, { size: 12, weight: 600, align: sign < 0 ? "right" : "left" });
    }
    text(ctx, row.el, w / 2, y, { size: Math.min(14, step * 0.7), weight: 700, align: "center" });
    text(ctx, same ? "✓" : "≠", w - 8, y, { size: 13, weight: 700, colour: same ? "#7fe0a3" : "#ffb48a", align: "right" });
  });
}

// --- Buttons -----------------------------------------------------------------------------------------------------

export function panel({ s, act }) {
  const { t, lang, world } = s;
  const words = t.balance;
  const choice = h("select", { id: "reaction" }, h("option", { value: "", text: words.ownChoice }), ...REACTIONS.map((r) => h("option", { value: r.id, text: r[lang].name })));
  choice.addEventListener("change", () => choice.value && act((w) => Object.assign(w, make({ reaction: choice.value, own: null, coefficients: null }))));
  const own = h("input", { type: "text", id: "own", maxLength: 160, value: world.own ?? "", autocomplete: "off", spellcheck: false, attrs: { "aria-describedby": "own-help", autocapitalize: "off", placeholder: "C2H6 + O2 -> CO2 + H2O" } });
  const use = () => act((w) => useOwn(w, own.value));
  own.addEventListener("keydown", (event) => event.key === "Enter" && !event.isComposing && use());
  const button = (id, label, action) => {
    const node = h("button", { type: "button", class: "btn", id, text: label });
    node.addEventListener("click", action);
    return node;
  };
  const steppers = h("div", { class: "species", id: "species" });
  steppers.addEventListener("click", (event) => {
    const hit = event.target instanceof Element ? event.target.closest("[data-step]") : null;
    if (!hit) return;
    const [i, by] = hit.dataset.step.split(" ").map(Number);
    act((w) => {
      w.error = null;
      w.coefficients = w.coefficients.map((n, k) => (k === i ? Math.max(1, Math.min(MAX_COEFFICIENT, n + by)) : n));
    });
  });
  return [
    steppers,
    h("label", { class: "field wide", htmlFor: "reaction" }, h("span", { text: words.choose }), choice),
    h("div", { class: "row" },
      button("answer", words.answer, () => act((w) => {
        const { coefficients } = solve(w.equation);
        if (coefficients) Object.assign(w, { coefficients, shown: true });
      })),
      button("ones", words.ones, () => act((w) => Object.assign(w, { coefficients: w.coefficients.map(() => 1), shown: false })))),
    h("label", { class: "field wide", htmlFor: "own" }, h("span", { text: words.own }), own),
    h("div", { class: "row" }, button("use", words.use, use), h("span", { class: "note", id: "own-help", text: words.ownHelp })),
  ];
}
export function refresh({ world, t }) {
  const { equation, coefficients } = world;
  $("reaction").value = world.reaction ?? "";
  $("answer").disabled = solve(equation).status !== "ok";
  const key = JSON.stringify([world.reaction, world.own, t.title]);
  if ($("species").dataset.key !== key) {
    $("species").dataset.key = key;
    $("species").replaceChildren(...[...equation.left, ...equation.right].map(({ formula }, i) => {
      const name = pretty(formula);
      const step = (by, sign, label) => h("button", { type: "button", class: "btn square", attrs: { "data-step": `${i} ${by}`, "aria-label": fill(label, { name }) } }, h("span", { text: sign, attrs: { "aria-hidden": "true" } }));
      return h("div", { class: `specie${i === equation.left.length ? " first-product" : ""}`, attrs: { role: "group", "aria-label": name } },
        h("span", { class: "formula", text: `${i === equation.left.length ? "→ " : i ? "+ " : ""}${name}` }), step(-1, "−", t.balance.fewer), h("output", { id: `n-${i}` }), step(1, "+", t.balance.more));
    }));
  }
  coefficients.forEach((n, i) => {
    $(`n-${i}`).textContent = String(n);
    const [less, more] = $(`n-${i}`).parentElement.querySelectorAll("button");
    less.disabled = n <= 1;
    more.disabled = n >= MAX_COEFFICIENT;
  });
}
