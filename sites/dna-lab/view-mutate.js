// Scene 2: change letters in the DNA and compare the protein before and after.
import { AMINO_ACIDS, substitutionCensus, three } from "./code.js?v=a922cbabc8";
import { button, card, choice, segment, slider, table } from "./controls.js?v=a922cbabc8";
import { h } from "./dom.js?v=a922cbabc8";
import { AXIS, DARK, GROUP_COLOURS, INK, MUTED, SERIES, box, clear, letter, line, text } from "./draw.js?v=a922cbabc8";
import { fill, fixed, percent, plural } from "./format.js?v=a922cbabc8";
import { express } from "./gene.js?v=a922cbabc8";
import { applyEdit, classify, hgvs, swap, toEdit } from "./mutations.js?v=a922cbabc8";
import { valid, SPECS } from "./settings.js?v=a922cbabc8";

/** Ready-made changes: [id, sequence, settings]. */
export const PRESETS = Object.freeze([
  ["sickle", "hbb", { op: "sub", at: 20, base: "T" }],
  ["hbsilent", "hbb", { op: "sub", at: 18, base: "C" }],
  ["stop", "hbb", { op: "sub", at: 52, base: "T" }],
  ["shift", "hbb", { op: "del", at: 20, n: 1 }],
  ["three", "hbb", { op: "del", at: 19, n: 3 }],
  ["cag", "repeat", { op: "rep", at: 13, n: 3, times: 10 }],
  ["start", "repeat", { op: "sub", at: 9, base: "A" }],
  ["readon", "repeat", { op: "sub", at: 37, base: "C" }],
  ["splice", "first", { op: "sub", at: 19, base: "A" }],
]);

export function make(settings, dna) {
  const seq = dna.seq;
  const at = Math.min(settings.at, seq.length);
  const edit = toEdit(seq, { ...settings, at });
  const gene = express(seq);
  if (edit.error) return { seq, at, error: edit.error, gene, limits: { at: seq.length } };
  const result = classify(seq, edit);
  return { seq, at, edit, gene, result, changedGene: express(result.changed), name: hgvs(seq, edit), limits: { at: seq.length } };
}

export function look({ world, t }) {
  const m = t.mutate;
  if (world.error) return [m.cannot, m.errors[world.error]];
  const { result } = world;
  const words = m.kinds[result.kind];
  if (result.kind === "unknown") return [`${words[0]}.`, m.unknowns[result.why]];
  const stop = result.after && !result.after.complete && result.before?.complete ? ` ${m.runsOut}` : "";
  return [`${words[0]}.`, words[1] + stop];
}
export function readings({ world, t, lang }) {
  const m = t.mutate;
  const { result, name } = world;
  const size = (read, unknown) => (unknown || !read ? "?" : plural(read.complete ? read.protein.length : `≥ ${read.protein.length}`, t.gene.aminoOne, t.gene.aminoValue));
  if (!result) return [["kind", "–"], ["dnaName", "–"], ["proteinName", "–"], ["before", size(world.gene.read)], ["after", "–"], ["frame", "–"]];
  const delta = result.changed.length - world.seq.length;
  return [
    ["kind", m.kinds[result.kind][0]],
    ["dnaName", name?.c ?? "–"],
    ["proteinName", name?.p ?? "–"],
    ["before", size(result.before)],
    ["after", size(result.after, result.kind === "splice")],
    ["frame", delta ? fill(m.frameValue, { n: (delta > 0 ? "+" : "") + fixed(delta, lang), kept: delta % 3 ? m.frameLost : m.frameKept }) : m.frameSame],
  ];
}

export function panel(api) {
  const m = api.t.mutate;
  const move = (by) => api.set((s, world) => ({ at: Math.max(1, Math.min(world.seq.length, world.at + by)) }));
  const insertion = h("input", { type: "text", id: "set-ins", maxLength: SPECS.mutate.ins.max, autocomplete: "off", spellcheck: false, attrs: { autocapitalize: "characters", "aria-describedby": "ins-help" } });
  insertion.addEventListener("input", () => {
    const value = valid(SPECS.mutate.ins, insertion.value.trim().toUpperCase());
    insertion.setAttribute("aria-invalid", String(value === null));
    if (value) api.set({ ins: value });
  });
  const box = {
    base: segment(api, "base", m.newBase, ["A", "C", "G", "T"].map((b) => [b, b, fill(m.changeTo, { b })])),
    ins: h("label", { class: "field", htmlFor: "set-ins" }, h("span", { text: m.insert }), insertion, h("span", { class: "note", id: "ins-help", text: m.insertHelp })),
    n: slider(api, "n", (n, s) => fill(s.settings.op === "rep" ? m.repeatN : m.deleteN, { n })),
    times: slider(api, "times", (n) => fill(m.times, { n })),
  };
  const shown = { sub: ["base"], ins: ["ins"], del: ["n"], rep: ["n", "times"] };
  api.track((s) => {
    for (const [key, node] of Object.entries(box)) node.hidden = !shown[s.settings.op].includes(key);
    if (document.activeElement !== insertion) {
      insertion.value = s.settings.ins;
      insertion.setAttribute("aria-invalid", "false");
    }
  });
  const preset = h("select", { id: "preset" }, h("option", { value: "", text: m.presetChoose }), ...PRESETS.map(([id]) => h("option", { value: id, text: m.presets[id][0] })));
  preset.addEventListener("change", () => {
    const found = PRESETS.find(([id]) => id === preset.value);
    if (found) api.openExample(found[1], found[2]);
  });
  const about = h("p", { class: "note", id: "preset-about" });
  api.track((s) => {
    // The list shows a ready-made change only while the bench really shows it.
    const current = PRESETS.find(([, example, set]) => s.dna.example === example && Object.entries(set).every(([k, v]) => s.settings[k] === v));
    preset.value = current?.[0] ?? "";
    about.textContent = current ? m.presets[current[0]][1] : "";
    about.hidden = !current;
  });
  return [
    segment(api, "op", m.opLabel, ["sub", "ins", "del", "rep"].map((op) => [op, m.ops[op]])),
    h("div", { class: "row place" }, button("back", "◀", () => move(-1), "btn square"), slider(api, "at", (_, s) => fill(m.at[s.settings.op], { n: s.world.at, b: s.world.seq[s.world.at - 1], all: s.world.seq.length })), button("forth", "▶", () => move(1), "btn square")),
    box.base, box.ins, box.n, box.times,
    h("label", { class: "field wide", htmlFor: "preset" }, h("span", { text: m.presetLabel }), preset),
    about,
    h("p", { class: "note" }, h("span", { id: "which-dna" }), " ", button("to-gene", m.editDna, () => api.open("gene"))),
  ];
}
export function wire(api) {
  document.getElementById("back").setAttribute("aria-label", api.t.mutate.previous);
  document.getElementById("forth").setAttribute("aria-label", api.t.mutate.next);
  api.track((s) => {
    document.getElementById("which-dna").textContent = fill(api.t.mutate.uses, { name: s.dnaName });
  });
}

/** The two proteins letter by letter; what differs from the same place in the other one is marked. */
function pair(one, other, t) {
  if (!one) return h("p", { text: t.mutate.notKnown });
  return h("p", { class: "protein" }, ...Array.from(one.protein, (a, i) => {
    const differs = other && a !== other.protein[i];
    const node = h(differs ? "mark" : "span", { class: "aa", text: a, title: `${t.amino[a]} (${three(a)}) ${i + 1}` });
    node.dataset.group = AMINO_ACIDS[a].group;
    return node;
  }), one.complete ? h("span", { class: "aa", text: "*", title: t.gene.stop, attrs: { "data-group": "stop" } }) : h("span", { text: " …" }));
}
export function cards({ world, dna, t, lang }) {
  const m = t.mutate;
  const census = substitutionCensus();
  const out = [];
  if (world.result) {
    const { result, name } = world;
    const { before, after, kind } = result;
    const change = kind === "missense" && name?.old ? swap(name.old, name.now) : null;
    out.push(card("compare", m.compareTitle,
      h("h4", { text: m.beforeTitle }), pair(before, null, t),
      h("h4", { text: m.afterTitle }), pair(kind === "splice" ? null : after, before, t),
      kind === "inframe" || kind === "frameshift" || kind === "startloss" || kind === "newstart" ? h("p", { class: "note", text: m.markNote }) : null,
      change ? h("p", { id: "swap", text: `${fill(m.swap, { from: t.amino[name.old], to: t.amino[name.now], a: t.groups[change.from.group], b: t.groups[change.to.group] })} ${change.sameGroup ? m.swapSame : m.swapOther} ${m.swapCaution}` }) : null,
      name?.p ? h("p", { class: "note", id: "numbering", text: fill(m.numbering, { p: name.p, n: name.number }) + (dna.example === "hbb" && name.number > 1 ? fill(m.numberingOld, { n: name.number - 1 }) : "") }) : null));
  }
  out.push(
    card("kinds", m.kindsTitle, h("dl", { class: "kinds" }, ...["silent", "missense", "nonsense", "frameshift", "inframe", "startloss", "stoploss", "newstart", "utr", "intron", "splice", "unknown"].flatMap((k) => [h("dt", { text: m.kinds[k][0], class: world.result?.kind === k ? "now" : null }), h("dd", { text: m.kindsAbout[k] })]))),
    card("census", m.censusTitle, h("p", { text: fill(m.censusText, { total: census.total }) }), table("census", m.censusCaption, [m.kind, m.count, m.share], ["silent", "missense", "nonsense"].map((k) => [m.kinds[k][0], fixed(census[k], lang), percent(census[k] / census.total, lang)])), h("p", { class: "note", text: m.censusNote })),
    card("sickle", m.sickleTitle, ...m.sickle.map((text) => h("p", { text })), h("p", { class: "note", text: t.adviceNote })),
  );
  return out;
}

/** Two rows, before and after: the letters round the change, the codons and their amino acids. */
export function draw(c, { world, t }) {
  const { ctx, w, h } = c;
  clear(c);
  const { seq, edit, result } = world;
  const size = w > 560 ? 17 : 14;
  const fit = Math.floor((w - 16) / size);
  const p = edit ? edit.p : world.at - 1;
  const first = Math.max(0, Math.min(Math.max(0, seq.length - fit), p - Math.floor(fit / 2)));
  const changed = edit ? applyEdit(seq, edit) : seq;
  const left = 8 + size / 2;
  // Where the letters of the reading are, in the DNA of the row: the codon and amino acid of each place.
  const row = (dna, gene, y, title, from, to, colour) => {
    text(ctx, title, 8, y - size * 2.45, { size: 12, weight: 600, max: w - 16 });
    if (to > from) box(ctx, left + (from - first) * size - size / 2 - 1, y - size * 0.85, (to - from) * size + 2, size * 1.7, `${colour}44`, { stroke: colour, width: 2, r: 4 });
    else line(ctx, [[left + (from - first) * size - size / 2, y - size * 1.1], [left + (from - first) * size - size / 2, y + size * 1.1]], colour, 3);
    for (let i = first; i < Math.min(dna.length, first + fit); i += 1) letter(ctx, dna[i], left + (i - first) * size, y, size);
    if (!gene?.read) return;
    gene.read.codons.forEach((codon) => {
      const places = [0, 1, 2].map((k) => gene.map[codon.at + k]).filter((i) => i >= first && i < first + fit);
      if (!places.length) return;
      const xs = places.map((i) => left + (i - first) * size);
      line(ctx, [[xs[0] - size * 0.4, y + size * 0.85], [xs.at(-1) + size * 0.4, y + size * 0.85]], codon.amino === "*" ? "#ff9e9e" : MUTED, 2, xs.at(-1) - xs[0] > size * 2.5 ? [2, 3] : []);
      const x = (xs[0] + xs.at(-1)) / 2;
      const stop = codon.amino === "*";
      const wide = size * 2.3;
      box(ctx, x - wide / 2, y + size * 1.05, wide, size * 1.15, stop ? "#ff9e9e" : GROUP_COLOURS[AMINO_ACIDS[codon.amino].group], { r: 5 });
      text(ctx, stop ? t.gene.stopShort : three(codon.amino), x, y + size * 1.65, { size: size * 0.78, weight: 700, colour: DARK, align: "center", max: wide - 2 });
    });
  };
  const m = t.mutate;
  row(seq, world.gene, h * 0.29, m.beforeRow, p, edit ? p + edit.d : p + 1, SERIES[1]);
  line(ctx, [[8, h * 0.5], [w - 8, h * 0.5]], AXIS, 1);
  if (!result) text(ctx, m.cannot, w / 2, h * 0.75, { size: 14, weight: 700, align: "center" });
  else row(changed, result.kind === "splice" ? null : world.changedGene, h * 0.79, `${m.afterRow}: ${m.kinds[result.kind][0]}`, p, p + edit.ins.length, SERIES[2]);
  if (first > 0) text(ctx, "…", 3, h * 0.29, { colour: INK });
}
