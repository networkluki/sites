// Scene 1: from the DNA in the text field to a protein. The two pictures are the workshop (copying,
// splicing, the ribosome) and the double helix.
import { AMINO_ACIDS, CODONS, GROUPS, STOPS, TABLE_1, TABLE_1_STARTS, TABLE_2, aminoOf, charge, proteinMass, three } from "./code.js?v=a922cbabc8";
import { button, card, check, choice, segment, table } from "./controls.js?v=a922cbabc8";
import { h } from "./dom.js?v=a922cbabc8";
import { AXIS, BASE_COLOURS, DARK, GRID, GROUP_COLOURS, INK, MUTED, SERIES, box, clear, disc, hatch, letter, line, smooth, text } from "./draw.js?v=a922cbabc8";
import { complement, express, gcShare, hydropathyMean, phases, reverseComplement, sixFrames, timeline, transcribe } from "./gene.js?v=a922cbabc8";
import { backbone } from "./helix.js?v=a922cbabc8";
import { fill, fixed, list, percent, plural } from "./format.js?v=a922cbabc8";

export const rate = 2.2;
export function make(settings, dna) {
  const gene = express(dna.seq, settings);
  const steps = timeline(gene);
  return { gene, steps, count: steps.length - 1, pos: steps.length - 1, phases: phases(steps) };
}
/** After a change the result is what is asked for: the last step. */
export const keepPlace = () => null;
const stepOf = (world) => world.steps[Math.min(world.count, Math.floor(world.pos + 1e-9))];

/** The letters of the transfer RNA for a codon, read 5′ to 3′ like all sequences here. */
export const anticodon = (codon) => transcribe(reverseComplement(codon.replace(/U/g, "T")));

/* --- Words ------------------------------------------------------------------------------------------------- */
const pretty = (protein, max = 24) => (protein.length > max ? `${protein.slice(0, max)}…` : protein);
export function look({ world, t, lang }) {
  const g = t.gene;
  const { gene } = world;
  const step = stepOf(world);
  const codon = step.codon === undefined ? null : gene.read.codons[step.codon];
  if (step.kind === "dna") return [g.stepDna, fill(g.stepDnaText, { n: gene.pre.length })];
  if (step.kind === "transcribe") return [fill(g.stepRna, { n: step.made, all: gene.pre.length }), g.stepRnaText];
  if (step.kind === "loop") return [g.stepLoop, g.rules[gene.parts[step.part].rule]];
  if (step.kind === "cut") return [g.stepCut, g.stepCutText];
  if (step.kind === "mrna") return [g.stepMrna, fill(gene.cut ? g.stepMrnaText : g.stepMrnaWhole, { n: gene.mrna.length })];
  if (step.kind === "nostart") return [g.noStart, g.noStartText];
  if (step.kind === "stall") return [g.stall, fill(g.stallText, { n: gene.read.protein.length, protein: pretty(gene.read.protein) || "–" })];
  if (step.kind === "stop") return [fill(g.stepStop, { codon: codon.codon, n: gene.read.protein.length }), fill(g.stepStopText, { protein: pretty(gene.read.protein) || "–" })];
  const amino = AMINO_ACIDS[codon.amino];
  const words = { codon: codon.codon, name: t.amino[codon.amino], three: amino.three, one: amino.one, anti: anticodon(codon.codon), n: step.codon + 1 };
  return [fill(g.stepCodon, words), fill(step.kind === "start" && codon.codon === "AUG" ? g.stepStartText : g.stepCodonText, words)];
}
export function readings({ world, dna, t, lang }) {
  const { gene } = world;
  const { read } = gene;
  const introns = gene.parts.filter((p) => p.intron).length;
  return [
    ["bases", `${dna.seq.length} / 600`],
    ["parts", fill(t.gene.partsValue, { exons: gene.parts.length - introns, introns })],
    ["gc", percent(gcShare(dna.seq), lang, 0)],
    ["mrna", plural(gene.mrna.length, t.gene.lettersOne, t.gene.lettersValue)],
    ["protein", read ? plural(read.protein.length, t.gene.aminoOne, t.gene.aminoValue) : "–"],
    ["state", t.gene.states[gene.status]],
    ["mass", read?.protein ? `${fixed(proteinMass(read.protein) / 1000, lang, 2)} kDa` : "–"],
    ["charge", read?.protein ? (charge(read.protein) > 0 ? "+" : "") + fixed(charge(read.protein), lang) : "–"],
    ["hydropathy", read?.protein ? fixed(hydropathyMean(read.protein), lang, 2) : "–"],
  ];
}

/* --- Panel --------------------------------------------------------------------------------------------------- */
export function panel(api) {
  const { t } = api;
  const g = t.gene;
  const jump = (name, id) => button(id, name, () => api.jump(api.world().phases[id.slice(5)]));
  return [
    api.dnaEditor(),
    h("div", { class: "row tight", attrs: { role: "group", "aria-label": g.jumpLabel } }, jump(g.jumpDna, "jump-dna"), jump(g.jumpRna, "jump-rna"), jump(g.jumpMrna, "jump-mrna"), jump(g.jumpProtein, "jump-protein")),
    h("div", { class: "row" }, check(api, "splice", g.spliceOn)),
    choice(api, "start", g.startLabel, () => ["aug", "1", "2", "3"].map((v) => [v, g.starts[v]])),
    segment(api, "strand", g.strandLabel, [["f", g.strandF], ["r", g.strandR]]),
  ];
}

/* --- Cards ----------------------------------------------------------------------------------------------------- */
const amino = (one, t) => {
  const node = h("span", { class: "aa", text: one, title: one === "*" ? t.gene.stop : `${t.amino[one]} (${three(one)})` });
  node.dataset.group = one === "*" ? "stop" : AMINO_ACIDS[one].group;
  return node;
};
function messenger({ world, t }) {
  const { gene } = world;
  const { read } = gene;
  if (!read) return h("p", { class: "codons" }, h("span", { class: "untranslated", text: gene.mrna }));
  const end = read.end ?? read.start + 3 * read.codons.length;
  return h("p", { class: "codons", id: "codons" }, h("span", { class: "untranslated", text: gene.mrna.slice(0, read.start) }), " ",
    ...read.codons.flatMap((c) => [h("span", { class: `codon${c.amino === "*" ? " stop" : ""}`, title: c.amino === "*" ? t.gene.stop : `${t.amino[c.amino]} (${three(c.amino)})` }, h("span", { text: c.codon }), h("span", { class: "sr-only", text: " " }), h("b", { text: c.amino })), " "]),
    h("span", { class: "untranslated", text: gene.mrna.slice(end) }));
}
function codeTable(t) {
  const letters = ["U", "C", "A", "G"];
  const cell = (codon) => {
    const one = aminoOf(codon);
    const node = h("span", { class: "code-cell" }, h("span", { text: codon }), " ", h("b", { text: one === "*" ? t.gene.stopShort : three(one) }), h("span", { class: "sr-only", text: one === "*" ? "" : `, ${t.amino[one]}` }), one === "*" ? null : ` ${one}`, codon === "AUG" ? ` ${t.gene.startShort}` : null);
    node.dataset.group = one === "*" ? "stop" : AMINO_ACIDS[one].group;
    return node;
  };
  const rows = letters.flatMap((a) => letters.map((c) => [`${a}–${c}`, ...letters.map((b) => cell(a + b + c))]));
  return table("code", t.gene.codeCaption, [t.gene.codeCorner, ...letters.map((b) => fill(t.gene.codeMiddle, { b }))], rows, "code");
}
const fold = (id, title, ...children) => h("details", { class: "fold", id: `fold-${id}` }, h("summary", { text: title }), h("div", { class: "fold-body" }, ...children));
export function cards(s) {
  const { world, t, lang } = s;
  const g = t.gene;
  const { gene } = world;
  const introns = gene.parts.filter((p) => p.intron);
  const frames = sixFrames(gene.mrna.replace(/U/g, "T"));
  const differ = CODONS.filter((_, i) => TABLE_1[i] !== TABLE_2[i]);
  return [
    card("protein", g.proteinTitle,
      gene.read?.protein ? h("p", { class: "protein", id: "protein" }, ...Array.from(gene.read.protein, (one) => amino(one, t)), gene.read.complete ? amino("*", t) : h("span", { text: " …" })) : h("p", { text: g.noStartText }),
      gene.read?.protein ? h("p", { class: "note", id: "protein-long", text: Array.from(gene.read.protein.slice(0, 30), three).join("-") + (gene.read.protein.length > 30 ? "…" : "") }) : null,
      h("ul", { class: "legend" }, ...GROUPS.map((group) => {
        const key = h("span", { class: "aa", text: { nonpolar: "L", polar: "S", positive: "K", negative: "D" }[group], attrs: { "aria-hidden": "true" } });
        key.dataset.group = group;
        return h("li", {}, key, t.groups[group]);
      })),
      h("p", { class: "note", text: g.proteinNote })),
    card("mrna", g.mrnaTitle, h("div", { class: "scroll-box", id: "wrap-mrna", tabIndex: 0, attrs: { role: "region", "aria-labelledby": "card-mrna-title" } }, messenger(s)),
      introns.length ? h("p", { class: "note", id: "introns" }, fill(g.intronCount, { n: introns.length }), " ", ...[...new Set(introns.map((p) => p.rule))].map((rule) => `${g.rules[rule]} `), gene.cut ? "" : g.notSpliced) : null),
    card("frames", g.framesTitle, table("frames", g.framesCaption, [g.frame, g.frameOpen, g.frameText], frames.map((f) => [f.name, f.open.length ? fixed(f.open.length, lang) : "–", h("span", { class: "mono", text: f.aminos || "–" })]), "frames"), h("p", { class: "note", text: g.framesNote })),
    card("code", g.codeTitle, codeTable(t), fold("aminos", g.aminoTitle, table("aminos", g.aminoCaption, [t.name, g.short, g.group, g.hydropathy, g.massShort, g.codons], Object.values(AMINO_ACIDS).map((a) => [t.amino[a.one], `${a.three}, ${a.one}`, t.groups[a.group], fixed(a.hydropathy, lang, 1), fixed(a.mass, lang, 1), a.codons.map((c) => c.replace(/T/g, "U")).join(" ")]))),
      h("p", { class: "note", text: fill(g.codeNote, { stops: list(STOPS.map((c) => c.replace(/T/g, "U")), lang), starts: list(TABLE_1_STARTS.filter((c) => c !== "ATG").map((c) => c.replace(/T/g, "U")), lang), differ: list(differ.map((c) => c.replace(/T/g, "U")), lang) }) })),
  ];
}

/* --- The workshop -------------------------------------------------------------------------------------------------- */
const PLACE = 14; // px per letter
function strandView(c, world, made, t) {
  const { ctx, w, h } = c;
  const { gene } = world;
  const length = gene.pre.length;
  const size = w > 560 ? 17 : PLACE;
  const fit = (w - 44) / size;
  const first = Math.max(0, Math.min(length - fit, made - fit * 0.55));
  const X = (i) => 22 + (i - first + 0.5) * size + (length < fit ? ((fit - length) * size) / 2 : 0);
  const [top, gap] = [h * 0.26, size * 1.35];
  const working = made > 0 && made < length;
  const open = (i) => (working ? smooth(1 - Math.max(0, Math.abs(i - (made - 3.5)) - 4) / 3) : 0); // the bubble
  const lift = (i) => open(i) * h * 0.09;
  if (working) {
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(X(made - 3.5), top + gap * 0.5 + h * 0.12, size * 7.5, h * 0.33, 0, 0, 2 * Math.PI);
    ctx.fillStyle = SERIES[3];
    ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, t.gene.polymerase, X(made - 3.5), h * 0.055 + 2, { size: 11, colour: "#dcc6ff", align: "center", max: w * 0.5, inside: w });
  }
  const rnaY = top + gap + h * 0.3;
  for (let i = Math.max(0, Math.floor(first)); i < Math.min(length, first + fit + 1); i += 1) {
    const x = X(i);
    if (x < 26 || x > w - 26) continue;
    const y1 = top - lift(i);
    const y2 = top + gap + lift(i) * 0.4;
    if (open(i) < 0.1) line(ctx, [[x, y1 + size * 0.5], [x, y2 - size * 0.5]], AXIS, 1.5);
    letter(ctx, gene.coding[i], x, y1, size);
    letter(ctx, gene.template[i], x, y2, size, { alpha: 0.85 });
    if (i < made) {
      const paired = working && i >= made - 8;
      if (paired) line(ctx, [[x, y2 + size * 0.6], [x, rnaY - size * 0.6]], "#8a94c0", 1.5, [2, 3]);
      letter(ctx, gene.pre[i], x, rnaY, size);
    }
  }
  const ends = { size: 11, weight: 700, colour: MUTED, align: "center" };
  text(ctx, "5′", 11, top, ends);
  text(ctx, "3′", w - 11, top, ends);
  text(ctx, "3′", 11, top + gap, ends);
  text(ctx, "5′", w - 11, top + gap, ends);
  if (made) text(ctx, "RNA", 13, rnaY - size * 1.05, { size: 10, weight: 700, colour: MUTED });
  overview(c, world, made / length);
}
/** The whole gene in small, along the bottom edge. */
function overview({ ctx, w, h }, { gene }, share) {
  const [left, right, y] = [12, w - 12, h - 10];
  const X = (i) => left + ((right - left) * i) / gene.pre.length;
  gene.parts.forEach((part) => {
    const x = X(part.from);
    if (part.intron) line(ctx, [[x, y], [X(part.to), y]], MUTED, 2, [3, 3]);
    else box(ctx, x, y - 4, X(part.to) - x, 8, "#41508a", { r: 2 });
  });
  line(ctx, [[left + (right - left) * share, y - 8], [left + (right - left) * share, y + 8]], INK, 2);
}
function spliceView(c, world, step, part, t) {
  const { ctx, w, h } = c;
  const { gene } = world;
  const gone = (i) => step.kind === "mrna" ? gene.cut : i < step.part || (i === step.part && step.kind === "cut");
  const looping = (i) => (step.kind === "loop" && i === step.part ? 0.4 + 0.6 * smooth(part) : 0);
  const left = gene.parts.map((p, i) => (p.intron && gone(i) ? 0 : (p.to - p.from) * (1 - looping(i))));
  const scale = Math.min(9, (w - 40) / left.reduce((a, b) => a + b, 0));
  let x = (w - left.reduce((a, b) => a + b, 0) * scale) / 2;
  const y = h * 0.62;
  let exon = 0;
  gene.parts.forEach((p, i) => {
    const wide = left[i] * scale;
    if (!p.intron) {
      exon += 1;
      box(ctx, x, y - 15, wide, 30, SERIES[exon % 2 ? 0 : 2], { r: 5 });
      if (exon % 2 === 0) hatch(ctx, x, y - 15, wide, 30, "#0b102255");
      if (wide > 22) text(ctx, wide > 64 ? `${t.gene.exon} ${exon}` : String(exon), x + wide / 2, y, { size: 12, weight: 700, colour: DARK, align: "center", max: wide - 6 });
    } else if (!gone(i)) {
      const loop = looping(i);
      if (loop) {
        const r = Math.min(h * 0.2, ((p.to - p.from) * scale) / 5);
        disc(ctx, x + wide / 2, y - r - 6, r, null, SERIES[4], 3);
        text(ctx, t.gene.spliceosome, x + wide / 2, y - 2 * r - 18, { size: 11, colour: SERIES[4], align: "center", inside: w });
      }
      line(ctx, [[x, y], [x + wide, y]], SERIES[4], 3, [5, 5]);
      if (!loop && wide > 40) text(ctx, t.gene.intron, x + wide / 2, y - 14, { size: 11, colour: SERIES[4], align: "center", max: wide });
    } else if (step.kind === "cut" && i === step.part) {
      const drift = smooth(part) * h * 0.12;
      const r = Math.min(h * 0.12, 20);
      disc(ctx, x, y - h * 0.28 - drift, r, null, SERIES[4], 3);
      text(ctx, t.gene.away, x + r + 8, y - h * 0.28 - drift, { size: 11, colour: SERIES[4] });
    }
    x += wide;
  });
  text(ctx, step.kind === "mrna" ? t.gene.finished : t.gene.first, 10, 13, { size: 12, weight: 600, max: w - 20 });
  text(ctx, "5′", 10, y, { size: 11, weight: 700, colour: MUTED, align: "center" });
  text(ctx, "3′", w - 10, y, { size: 11, weight: 700, colour: MUTED, align: "center" });
}
function carrier(ctx, x, y, up, codon, one, size, alpha = 1) {
  // A transfer RNA: a stem with the anticodon below and the amino acid on top.
  const anti = transcribe(complement(codon.replace(/U/g, "T")));
  ctx.globalAlpha = alpha;
  line(ctx, [[x, y - size * 0.8], [x, y - up]], "#8a94c0", 5);
  line(ctx, [[x - size * 0.9, y - up * 0.55], [x + size * 0.9, y - up * 0.55]], "#8a94c0", 5);
  ctx.globalAlpha = 1;
  Array.from(anti, (b, k) => letter(ctx, b, x + (k - 1) * size, y, size, { alpha }));
  if (one) bead(ctx, x, y - up, size * 0.82, one);
}
function bead(ctx, x, y, r, one) {
  disc(ctx, x, y, r, GROUP_COLOURS[AMINO_ACIDS[one].group], DARK, 1.5);
  text(ctx, one, x, y + 0.5, { size: r * 1.2, weight: 700, colour: DARK, align: "center" });
}
function ribosomeView(c, world, index, part, t) {
  const { ctx, w, h } = c;
  const { gene } = world;
  const { read } = gene;
  const steps = world.steps[index];
  const size = w > 560 ? 16 : 13;
  const y = h - 26;
  if (!read) {
    const fit = Math.floor((w - 40) / size);
    Array.from(gene.mrna.slice(0, fit), (b, i) => letter(ctx, b, 24 + i * size, y, size));
    text(ctx, t.gene.noStart, w / 2, h * 0.4, { size: 15, weight: 700, align: "center", max: w - 20 });
    return;
  }
  // The codon in the middle site of the ribosome; it slides on during the second half of a step.
  const at = (i) => {
    const s = world.steps[Math.min(world.count, i)];
    return s.codon === undefined ? read.codons.length - 1 : s.kind === "stop" ? s.codon - 1 : s.codon;
  };
  const ended = steps.kind === "stop" || steps.kind === "stall";
  const slide = ended || index >= world.count ? 0 : smooth((part - 0.55) / 0.45);
  const site = Math.max(0, at(index)) + slide * (Math.max(0, at(index + 1)) - Math.max(0, at(index)));
  const mid = w * 0.5;
  const X = (i) => mid + (i - (read.start + 3 * site + 1)) * size; // of letter i of the mRNA
  const up = Math.min(h * 0.4, 74);
  // The two halves of the ribosome.
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = SERIES[0];
  ctx.beginPath();
  ctx.ellipse(mid, y - up * 0.75, size * 7, up * 0.95, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = SERIES[3];
  ctx.beginPath();
  ctx.ellipse(mid, y + 6, size * 6, 19, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalAlpha = 1;
  const from = Math.max(0, Math.floor(read.start + 3 * site - w / size));
  for (let i = from; i < gene.mrna.length; i += 1) {
    const x = X(i);
    if (x < -size) continue;
    if (x > w + size) break;
    const inside = i >= read.start && (read.end === null ? i < read.start + 3 * read.codons.length : i < read.end);
    letter(ctx, gene.mrna[i], x, y, size, { alpha: inside ? 1 : 0.45 });
    if (inside && (i - read.start) % 3 === 0) line(ctx, [[x - size * 0.42, y + 13], [x + size * 2.42, y + 13]], (i - read.start) % 6 ? MUTED : INK, 2);
  }
  const made = steps.kind === "stop" ? steps.codon : steps.kind === "stall" ? read.codons.length : steps.codon + 1;
  const now = Math.max(0, at(index));
  const anticodon = y - size * 1.5;
  const top = anticodon - up;
  const holder = read.codons[now];
  if (holder && holder.amino !== "*") carrier(ctx, X(read.start + 3 * now + 1), anticodon, up, holder.codon, null, size, steps.kind === "stop" ? Math.max(0.15, 1 - part) : 1);
  // The next one comes in from the right while the ribosome waits.
  const next = read.codons[now + 1];
  if (!ended && next && next.amino !== "*") {
    const come = smooth(part / 0.5);
    carrier(ctx, X(read.start + 3 * (now + 1) + 1) + (1 - come) * size * 5, anticodon - (1 - come) * h * 0.18, up, next.codon, next.amino, size, 0.25 + 0.75 * come);
  }
  if (steps.kind === "stop" || (next?.amino === "*" && !ended)) {
    const x = X(read.start + 3 * (now + 1) + 1);
    box(ctx, x - size * 1.4, anticodon - size * 1.6, size * 2.8, size * 2.2, "#ff9e9e", { r: 6 });
    text(ctx, t.gene.stopShort, x, anticodon - size * 0.5, { size: 12, weight: 700, colour: DARK, align: "center", max: size * 2.6 });
  }
  // The chain leaves to the left, newest amino acid last.
  const r = size * 0.82;
  const headX = X(read.start + 3 * now + 1) - (steps.kind === "stop" ? size * 4 * smooth(part) : 0);
  const spots = [];
  for (let k = 0; k < made; k += 1) {
    const x = headX - k * r * 1.75;
    if (x < -r) break;
    spots.push([x, Math.max(r + 2, top - Math.sin(Math.min(k, 40) * 0.55) * Math.min(12, h * 0.05) - Math.min(k, 3) * h * 0.02), read.protein[made - 1 - k]]);
  }
  if (spots.length > 1) line(ctx, spots.map(([x, yy]) => [x, yy]), "#cdd3ee", 3);
  for (const [x, yy, one] of spots.reverse()) if (one) bead(ctx, x, yy, r, one);
  text(ctx, "5′", 10, y - size * 1.4, { size: 11, weight: 700, colour: MUTED, align: "center" });
  text(ctx, "3′", w - 10, y - size * 1.4, { size: 11, weight: 700, colour: MUTED, align: "center" });
  text(ctx, t.gene.ribosome, w - 8, 13, { size: 11, colour: "#a9cdf7", align: "right" });
}
export function draw(c, s) {
  const { world, t } = s;
  clear(c);
  const index = Math.min(world.count, Math.floor(world.pos + 1e-9));
  const part = s.calm ? 0 : world.pos - index;
  const step = world.steps[index];
  if (step.kind === "dna" || step.kind === "transcribe") {
    const made = step.made ?? 0;
    const next = world.steps[index + 1];
    strandView(c, world, made + (next?.kind === "transcribe" ? part * (next.made - made) : 0), t);
  } else if (step.kind === "loop" || step.kind === "cut" || step.kind === "mrna") spliceView(c, world, step, part, t);
  else ribosomeView(c, world, index, part, t);
}

/* --- The double helix ----------------------------------------------------------------------------------------------- */
/** The place in the DNA that the workshop is working on. */
function focusOf({ gene, steps, pos, count }) {
  const step = steps[Math.min(count, Math.floor(pos + 1e-9))];
  if (step.made !== undefined) return step.made;
  if (step.part !== undefined) return gene.parts[step.part].from;
  if (step.codon !== undefined) return gene.map[gene.read.codons[step.codon].at];
  return step.kind === "stall" ? gene.pre.length : 0;
}
export function drawSide(c, { world, turn, t }) {
  const { ctx, w, h } = c;
  clear(c);
  const { gene } = world;
  const length = gene.coding.length;
  const step = Math.max(9, Math.min(16, w / 26));
  const count = Math.min(length, Math.floor((w - 40) / step));
  const start = Math.round(Math.max(0, Math.min(length - count, focusOf(world) - count / 2)));
  const scale = Math.min(h * 0.36, step * 4.2) / 2.94;
  const [left, mid] = [(w - (count - 1) * step) / 2, h * 0.52];
  const spot = (i, strand) => {
    const p = backbone(i, strand, turn);
    return { x: left + (i - start) * step, y: mid - p.y * scale, z: p.z / 2.95 };
  };
  const parts = [];
  for (let i = start; i < start + count; i += 1) {
    const [a, b] = [spot(i, 0), spot(i, 1)];
    const m = { x: a.x, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
    parts.push({ z: (a.z + m.z) / 2, from: a, to: m, base: gene.coding[i] }, { z: (b.z + m.z) / 2, from: b, to: m, base: gene.template[i] });
    if (i > start) for (const strand of [0, 1]) {
      const [p, q] = [spot(i - 1, strand), spot(i, strand)];
      parts.push({ z: (p.z + q.z) / 2 + 0.05, from: p, to: q, strand });
    }
  }
  parts.sort((p, q) => p.z - q.z);
  for (const p of parts) {
    ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, Math.min(1, (p.z + 1) / 2));
    if (p.base) {
      const colour = BASE_COLOURS[p.base.toUpperCase()];
      line(ctx, [[p.from.x, p.from.y], [p.to.x, p.to.y]], colour, step * 0.42);
      if (Math.abs(p.from.y - p.to.y) > 15 && step >= 10) text(ctx, p.base, (p.from.x + p.to.x) / 2, (p.from.y + p.to.y) / 2, { size: Math.min(13, step), weight: 800, colour: INK, align: "center" });
    } else line(ctx, [[p.from.x, p.from.y], [p.to.x, p.to.y]], p.strand ? SERIES[1] : SERIES[0], 4.5, p.strand ? [1, 0] : []);
  }
  ctx.globalAlpha = 1;
  const at = (i, strand, words, dx) => text(ctx, words, spot(i, strand).x + dx, spot(i, strand).y, { size: 11, weight: 700, colour: strand ? SERIES[1] : SERIES[0], align: "center" });
  at(start, 0, "5′", -12);
  at(start, 1, "3′", -12);
  at(start + count - 1, 0, "3′", 12);
  at(start + count - 1, 1, "5′", 12);
  text(ctx, fill(t.gene.helixPart, { from: start + 1, to: start + count }), 6, 11, { size: 11, colour: MUTED, max: w - 12 });
  line(ctx, [[0, h - 0.5], [w, h - 0.5]], GRID, 1);
}
