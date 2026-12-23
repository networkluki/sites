// Scene 5: the methods of the laboratory: PCR, gels, sequencing, CRISPR as a principle, and what
// comparing two people's DNA can and cannot say.
import { button, card, check, dice, segment, slider, table } from "./controls.js?v=7178a18317";
import { h } from "./dom.js?v=7178a18317";
import { AXIS, DARK, GRID, INK, MUTED, SERIES, axes, box, clear, disc, letter, line, smooth, text } from "./draw.js?v=7178a18317";
import { fill, fixed, list, percent, sig } from "./format.js?v=7178a18317";
import { ENZYMES, ENZYME_IDS, LADDER, MAX_CYCLES, OVERLAP, RELATIVES, SOURCE_LENGTH, assemble, chanceMatches, copies, coverage, digest, gelDna, makeReads, migration, molecules, readSource, sharedDna, strands, traceCase, verdict } from "./lab.js?v=7178a18317";

const whole = (world) => Math.min(world.count, Math.floor(world.pos + 1e-9));

/** Whole numbers below a million as they are, larger ones with four digits. */
const amount = (value, lang) => (value < 1e6 ? fixed(value, lang) : sig(value, lang, 4));

/* --- PCR ---------------------------------------------------------------------------------------------------------- */
const DRAWN = 3; // cycles shown molecule by molecule
export const pcr = {
  rate: 1.1,
  live: true,
  // Three steps in each of the first cycles (apart, primers, copied), then one step per cycle.
  make: () => ({ count: 3 * DRAWN + (MAX_CYCLES - DRAWN), pos: 0 }),
  cycle: (world) => (whole(world) <= 3 * DRAWN ? Math.floor(whole(world) / 3) : whole(world) - 2 * DRAWN),
  look({ world, settings, t, lang }) {
    const k = t.pcr;
    const at = whole(world);
    const n = pcr.cycle(world);
    if (at === 0) return [k.before, k.beforeText];
    if (at < 3 * DRAWN && at % 3 === 1) return k.apart;
    if (at < 3 * DRAWN && at % 3 === 2) return k.primers;
    return [fill(n === 1 ? k.cycleOne : k.cycle, { n }), fill(k.cycleText, { copies: amount(copies(settings.start, n, settings.eff / 100), lang) })];
  },
  readings({ world, settings, lang }) {
    const n = pcr.cycle(world);
    const ideal = strands(n);
    return [
      ["cycle", String(n)], ["copies", amount(copies(settings.start, n, settings.eff / 100), lang)],
      ["growth", `${fixed(1 + settings.eff / 100, lang, 2)} ×`], ["exactShare", percent(ideal.exact / ideal.all, lang)],
    ];
  },
  panel: (api) => {
    const k = api.t.pcr;
    return [slider(api, "start", (n) => fill(n === 1 ? k.startOne : k.start, { n })), slider(api, "eff", (n) => fill(k.eff, { n })), h("p", { class: "note", text: k.help })];
  },
  cards({ settings, t, lang }) {
    const k = t.pcr;
    return [
      card("pcr", k.cardTitle, ...k.card.map((words) => h("p", { text: words }))),
      card("strands", k.tableTitle, table("strands", k.caption, [k.cycleHead, k.copiesHead, k.originalHead, k.longHead, k.exactHead], [0, 1, 2, 3, 4, 5, 10, 20, 30, 35].map((n) => {
        const s = strands(n);
        return [String(n), amount(copies(settings.start, n, settings.eff / 100), lang), ...[s.original, s.long, s.exact].map((x) => amount(x, lang))];
      })), h("p", { class: "note", text: k.tableNote })),
    ];
  },
  draw(c, { world, settings, t, calm, lang }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const at = whole(world);
    const k = calm ? 0 : world.pos - at;
    if (at >= 3 * DRAWN) {
      const n = pcr.cycle(world) + (calm ? 0 : k);
      const eff = settings.eff / 100;
      const high = Math.ceil(Math.log10(copies(settings.start, MAX_CYCLES, eff)));
      const step = c.h > 170 ? 2 : 4;
      const values = Array.from({ length: Math.floor(high / step) + 1 }, (_, i) => i * step);
      const a = axes(c, { x: [0, MAX_CYCLES], y: [0, high], xName: t.pcr.xAxis, yName: t.pcr.yAxis, lang, yTicks: { values, decimals: 0 }, yLabel: (v) => sig(10 ** v, lang, 1) });
      line(ctx, [[a.X(0), a.Y(Math.log10(settings.start))], [a.X(MAX_CYCLES), a.Y(Math.log10(copies(settings.start, MAX_CYCLES, eff)))]], AXIS, 2, [4, 5]);
      line(ctx, [[a.X(0), a.Y(Math.log10(settings.start))], [a.X(n), a.Y(Math.log10(copies(settings.start, n, eff)))]], SERIES[2], 3.5);
      disc(ctx, a.X(n), a.Y(Math.log10(copies(settings.start, n, eff))), 6, SERIES[2], INK);
      return;
    }
    // Molecules: original strands are longest, the wanted piece is thick.
    const before = molecules(Math.floor(at / 3));
    const phase = at % 3;
    const rows = before.length;
    const high = Math.min(52, (height - 30) / rows);
    const [left, right] = [18, w - 18];
    const [from, to] = [w * 0.34, w * 0.66];
    const strand = (kind, y, top, thick) => {
      const ends = kind === "o" ? [left, right] : kind === "l" ? (top ? [left + 10, to] : [from, right - 10]) : [from, to];
      line(ctx, [[ends[0], y], [ends[1], y]], kind === "o" ? "#8fa3d6" : kind === "l" ? SERIES[1] : SERIES[2], thick);
    };
    text(ctx, t.pcr.wanted, w / 2, 11, { size: 11, colour: SERIES[2], align: "center", max: w - 20 });
    ctx.globalAlpha = 0.14;
    box(ctx, from, 20, to - from, height - 24, SERIES[2]);
    ctx.globalAlpha = 1;
    before.forEach(([a, b], i) => {
      const y = 24 + (i + 0.5) * high;
      const gap = phase === 0 ? 3 + (at === 0 ? 0 : 0) : high * 0.22;
      const thick = Math.max(2, Math.min(5, high * 0.12));
      strand(a, y - gap, false, thick);
      strand(b, y + gap, true, thick);
      if (phase === 2) {
        // Primers sit at the ends of the wanted piece; the copy grows from them.
        const grown = 0.12 + (calm ? 0 : 0.88 * smooth(k));
        const inner = Math.max(2.5, gap * 0.45);
        line(ctx, [[to, y - gap + inner], [to - (to - from) * grown, y - gap + inner]], INK, thick);
        line(ctx, [[from, y + gap - inner], [from + (to - from) * grown, y + gap - inner]], INK, thick);
      }
    });
  },
};

/* --- Gels ----------------------------------------------------------------------------------------------------------- */
const DNA = gelDna();
export const gel = {
  make(settings) {
    if (settings.show === "trace") {
      const found = traceCase(settings.seed);
      return { lanes: [["ladder", LADDER], ["trace", found.trace], ["p1", found.people[0]], ["p2", found.people[1]], ["p3", found.people[2]]], answer: found.answer, guess: null };
    }
    const chosen = ENZYME_IDS.filter((e) => settings[e]);
    const { parts, cuts } = digest(DNA, chosen);
    return { lanes: [["ladder", LADDER], ["uncut", [DNA.length]], ["yours", parts]], parts, cuts, chosen };
  },
  look({ world, settings, t, lang }) {
    const k = t.gel;
    if (settings.show === "trace") {
      if (world.guess === null) return [k.whose, k.whoseText];
      return [world.guess === world.answer ? k.right : k.wrong, k.answers[world.answer]];
    }
    if (!world.chosen.length) return [k.uncut, k.uncutText];
    return [fill(world.parts.length === 1 ? k.partsOne : k.parts, { n: world.parts.length }), fill(k.partsText, { cuts: world.cuts.length, with: list(world.chosen, lang) })];
  },
  readings({ world, settings, t, lang }) {
    if (settings.show === "trace") return [["traceBands", String(new Set(world.lanes[1][1]).size)], ["answer", world.guess === null ? t.pedigree.hidden : t.gel.answersShort[world.answer]]];
    const sorted = [...world.parts].sort((a, b) => b - a);
    return [["pieces", String(sorted.length)], ["longest", `${fixed(sorted[0], lang)} bp`], ["shortest", `${fixed(sorted.at(-1), lang)} bp`], ["sum", `${fixed(sorted.reduce((a, b) => a + b, 0), lang)} bp`]];
  },
  panel(api) {
    const k = api.t.gel;
    const cut = h("div", { class: "stack" }, h("p", { class: "note", text: k.enzymes }), ...ENZYME_IDS.map((e) => check(api, e, `${e}: ${ENZYMES[e].site}`)));
    const trace = h("div", { class: "stack" }, dice(api, k.again, k.seed), h("div", { class: "row", attrs: { role: "group", "aria-label": k.whose } }, ...["1", "2", "3", "none"].map((id) => button(`guess-${id}`, k.guesses[id], () => api.act((world) => {
      world.guess = id;
    })))));
    api.track((s) => {
      cut.hidden = s.settings.show !== "cut";
      trace.hidden = s.settings.show !== "trace";
      for (const id of ["1", "2", "3", "none"]) trace.querySelector(`#guess-${id}`).setAttribute("aria-pressed", String(s.world.guess === id));
    });
    return [segment(api, "show", k.showLabel, [["cut", k.showCut], ["trace", k.showTrace]]), cut, trace, slider(api, "time", (n) => fill(k.time, { n }))];
  },
  cards({ world, settings, t, lang }) {
    const k = t.gel;
    return [
      card("bands", k.tableTitle, table("bands", k.caption, [k.lane, k.sizes], world.lanes.map(([name, sizes]) => [k.lanes[name], [...sizes].sort((a, b) => b - a).map((s) => fixed(s, lang)).join(", ")])), h("p", { class: "note", text: k.tableNote })),
      settings.show === "trace" ? card("forensic", k.forensicTitle, ...k.forensic.map((words) => h("p", { text: words }))) : card("gelhow", k.howTitle, ...k.how.map((words) => h("p", { text: words }))),
    ];
  },
  draw(c, { world, settings, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const [top, bottom] = [34, height - 8];
    const left = 44;
    const each = (w - left - 8) / world.lanes.length;
    text(ctx, "−", 14, top, { size: 18, weight: 800 });
    text(ctx, "+", 14, bottom - 6, { size: 18, weight: 800, colour: SERIES[1] });
    line(ctx, [[14, top + 14], [14, bottom - 18]], MUTED, 1.5, [3, 4]);
    box(ctx, left - 4, top - 6, w - left, bottom - top + 8, "#15224f", { r: 6 });
    world.lanes.forEach(([name, sizes], i) => {
      const x = left + each * (i + 0.5);
      const wide = Math.min(54, each * 0.62);
      text(ctx, t.gel.lanes[name], x, 14, { size: 12, weight: 600, align: "center", max: each - 4 });
      box(ctx, x - wide / 2, top - 2, wide, 5, "#0b1022", { stroke: "#5e6cab", width: 1, r: 1 });
      const counts = new Map();
      for (const size of sizes) counts.set(size, (counts.get(size) ?? 0) + 1);
      for (const [size, n] of counts) {
        const far = migration(size, settings.time);
        if (far > 1) continue;
        const y = top + 8 + far * (bottom - top - 14);
        // Longer pieces carry more dye and shine more.
        ctx.globalAlpha = Math.min(1, 0.45 + (0.55 * Math.log10(size * n)) / 3.5);
        box(ctx, x - wide / 2, y - 1.5, wide, n > 1 ? 4.5 : 3, "#aef7d0", { r: 1.5 });
        ctx.globalAlpha = 1;
        if (name === "ladder" && [3000, 1000, 500, 200, 100].includes(size)) text(ctx, String(size), x - wide / 2 - 3, y, { size: 9, colour: MUTED, align: "right" });
      }
    });
  },
};

/* --- Sequencing ------------------------------------------------------------------------------------------------------- */
export const reads = {
  make(settings) {
    const source = readSource(settings.seed, settings.repeat);
    const found = makeReads(source, settings);
    const contigs = assemble(found.map((r) => r.text));
    const depth = coverage(source, found);
    return { source, reads: found, contigs, depth, verdict: verdict(source, contigs), bare: depth.filter((d) => d === 0).length };
  },
  look: ({ world, t }) => [fill(world.contigs.length === 1 ? t.reads.piece : t.reads.pieces, { n: world.contigs.length }), t.reads.verdicts[world.verdict]],
  readings({ world, lang }) {
    const letters = world.reads.reduce((sum, r) => sum + r.text.length, 0);
    return [["depth", `${fixed(letters / SOURCE_LENGTH, lang, 1)} ×`], ["bare", `${world.bare} / ${SOURCE_LENGTH}`], ["contigs", String(world.contigs.length)], ["longestPiece", String(world.contigs[0].length)]];
  },
  panel: (api) => {
    const k = api.t.reads;
    return [dice(api, k.again, api.t.cross.seed), slider(api, "count", (n) => fill(k.count, { n })), slider(api, "length", (n) => fill(k.length, { n })), check(api, "repeat", k.repeat), h("p", { class: "note", text: fill(k.help, { n: OVERLAP }) })];
  },
  cards({ world, t }) {
    const k = t.reads;
    return [
      card("contigs", k.contigsTitle, table("contigs", k.caption, [k.piece2, k.lengthHead, k.letters], world.contigs.slice(0, 12).map((x, i) => [String(i + 1), String(x.length), h("span", { class: "mono", text: x })])), h("h4", { text: k.truth }), h("p", { class: "mono wrap", id: "source", text: world.source })),
      card("readsreal", k.realTitle, ...k.real.map((words) => h("p", { text: words }))),
    ];
  },
  draw(c, { world, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const X = (i) => 8 + ((w - 16) * i) / SOURCE_LENGTH;
    text(ctx, t.reads.above, 8, 11, { size: 11, colour: MUTED, max: w - 16 });
    const high = height * 0.2;
    const most = Math.max(4, ...world.depth);
    world.depth.forEach((d, i) => {
      if (d) box(ctx, X(i), 22 + high * (1 - d / most), Math.max(1, X(i + 1) - X(i) - 0.5), high * (d / most), SERIES[0], { r: 0 });
      else box(ctx, X(i), 22 + high - 5, X(i + 1) - X(i), 5, "#ff9e9e", { r: 0 });
    });
    // Reads packed in rows, each where it really came from.
    const rows = [];
    const top = 22 + high + 8;
    const each = Math.min(9, (height - top - 24) / Math.max(1, Math.max(...world.depth) + 1));
    for (const r of [...world.reads].sort((a, b) => a.from - b.from)) {
      let row = rows.findIndex((end) => end < r.from);
      if (row < 0) row = rows.push(0) - 1;
      rows[row] = r.from + r.text.length;
      const y = top + row * each;
      if (y + each < height - 18) box(ctx, X(r.from) + 0.5, y, X(r.from + r.text.length) - X(r.from) - 1, Math.max(1.5, each - 2), row % 2 ? "#6fcdb9" : "#8fe3d0", { r: 2 });
    }
    // The joined pieces along the bottom, longest first.
    let x = 8;
    const all = world.contigs.reduce((sum, k) => sum + k.length, 0);
    world.contigs.forEach((k, i) => {
      const wide = ((w - 16 - 3 * (world.contigs.length - 1)) * k.length) / all;
      box(ctx, x, height - 15, wide, 10, world.verdict === "wrong" ? "#ff9e9e" : SERIES[4], { r: 3 });
      if (wide > 16) text(ctx, String(i + 1), x + wide / 2, height - 10, { size: 9, weight: 800, colour: DARK, align: "center" });
      x += wide + 3;
    });
  },
};

/* --- CRISPR: the principle only ------------------------------------------------------------------------------------------- */
const TARGET = "GCATTACGGATCCTAGCTGGAGCA"; // invented; the enzyme needs the letters GG after a free one beside the place it finds
export const crispr = {
  rate: 0.3,
  live: true,
  make: () => ({ count: 4, pos: 0 }),
  look: ({ world, t }) => t.crispr.steps[whole(world)],
  readings: ({ world, t }) => [["crisprStep", `${whole(world) + 1} / 5`], ["crisprWho", t.crispr.who[whole(world)]]],
  panel: (api) => [h("p", { class: "note", text: api.t.crispr.help })],
  cards: ({ world, t }) => [
    card("crispr", t.crispr.cardTitle, h("ol", { class: "stages-list" }, ...t.crispr.steps.map(([a, b], i) => h("li", { class: i === whole(world) ? "now" : null }, h("strong", { text: a }), ` ${b}`)))),
    card("crisprlaw", t.crispr.useTitle, ...t.crispr.use.map((words) => h("p", { text: words }))),
  ],
  draw(c, { world, calm, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const at = whole(world);
    const k = calm ? 0 : smooth(world.pos - at);
    const n = TARGET.length;
    const size = Math.min(20, (w - 24) / n);
    const X = (i) => (w - n * size) / 2 + (i + 0.5) * size;
    const mid = height * 0.52;
    const [from, to] = [7, 17];
    const broken = at === 3 || (at === 2 && k > 0.6);
    const mended = at === 4;
    const pull = broken ? size * 0.9 : 0;
    const pair = (b) => ({ A: "T", T: "A", G: "C", C: "G" })[b];
    const near = at === 0 ? mid - height * 0.3 + k * height * 0.1 : mid;
    if (at <= 3) {
      ctx.globalAlpha = at === 3 ? 0.15 : 0.28;
      ctx.fillStyle = SERIES[3];
      ctx.beginPath();
      ctx.ellipse(X((from + to) / 2), near, size * 6.6, Math.min(height * 0.36, 70), 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.globalAlpha = 1;
      text(ctx, "Cas9", X((from + to) / 2), Math.max(24, near - Math.min(height * 0.3, 58)), { size: 13, weight: 700, colour: "#dcc6ff", align: "center" });
    }
    for (let i = 0; i < n; i += 1) {
      const shift = i < 14 ? -pull : pull;
      const open = at >= 1 && at <= 2 && i >= from && i < to ? size * 0.9 : 0;
      const changed = mended && i >= 13 && i < 15;
      const top = changed ? "GC"[i - 13] : TARGET[i];
      letter(ctx, top, X(i) + shift, mid - size * 0.75 - open, size);
      letter(ctx, pair(top), X(i) + shift, mid + size * 0.75 + open, size);
      if (open) letter(ctx, TARGET[i].replace("T", "U"), X(i), mid, size * 0.9);
      if (changed) box(ctx, X(i) - size / 2, mid - size * 1.5, size, size * 3, null, { stroke: INK, width: 2 });
    }
    if (at === 0) for (let i = from; i < to; i += 1) letter(ctx, TARGET[i].replace("T", "U"), X(i), near, size * 0.9);
    text(ctx, t.crispr.steps[at][0], w / 2, height - 12, { size: 13, weight: 700, align: "center", max: w - 16 });
  },
};

/* --- Comparing people: chance matches and relatives --------------------------------------------------------------------------- */
export const compare = {
  make: ({ people, rare }) => ({ n: 10 ** people, p: 10 ** -rare, ...chanceMatches(10 ** people, 10 ** -rare) }),
  look({ world, t, lang }) {
    const k = t.compare;
    return [fill(k.lead, { n: sig(world.expected, lang, 2) }), world.atLeastOne > 0.5 ? k.likely : world.atLeastOne > 0.001 ? k.some : k.unlikely];
  },
  readings: ({ world, lang }) => [["expectedMatches", sig(world.expected, lang, 2)], ["anyMatch", world.atLeastOne < 1e-4 ? `${sig(world.atLeastOne * 100, lang, 2)}\u00a0%` : percent(world.atLeastOne, lang, 2)]],
  panel: (api) => {
    const k = api.t.compare;
    return [slider(api, "people", (n, s) => fill(k.people, { n: fixed(10 ** n, s.lang) })), slider(api, "rare", (n, s) => fill(k.rare, { n: fixed(10 ** n, s.lang) })), h("p", { class: "note", text: k.help })];
  },
  cards({ t, lang }) {
    const k = t.compare;
    return [
      card("relatives", k.relativesTitle, table("relatives", k.caption, [k.relation, k.shared], RELATIVES.map(([id, steps, ways]) => [k.relatives[id], `${percent(sharedDna(steps, ways), lang, 2)}${id === "parent" ? ` (${k.always})` : ""}`])), h("p", { class: "note", text: k.relativesNote })),
      card("forensics", k.forensicTitle, h("h4", { text: k.canTitle }), h("ul", {}, ...k.can.map((x) => h("li", { text: x }))), h("h4", { text: k.cannotTitle }), h("ul", {}, ...k.cannot.map((x) => h("li", { text: x })))),
      card("ancestry", k.ancestryTitle, ...k.ancestry.map((x) => h("p", { text: x }))),
      card("privacy", k.privacyTitle, ...k.privacy.map((x) => h("p", { text: x }))),
    ];
  },
  draw(c, { t, lang }) {
    const { ctx, w, h: height } = c;
    clear(c);
    text(ctx, t.compare.drawTitle, 8, 12, { size: 12, weight: 600, max: w - 16 });
    const each = (height - 26) / RELATIVES.length;
    const left = Math.min(150, w * 0.42);
    RELATIVES.forEach(([id, steps, ways], i) => {
      const y = 26 + (i + 0.5) * each;
      const share = sharedDna(steps, ways);
      text(ctx, t.compare.relatives[id], 8, y, { size: 12, max: left - 14 });
      box(ctx, left, y - each * 0.3, w - left - 64, each * 0.6, null, { stroke: GRID, r: 3 });
      box(ctx, left, y - each * 0.3, Math.max(2, (w - left - 64) * share), each * 0.6, SERIES[i % 2 ? 2 : 0], { r: 3 });
      text(ctx, percent(share, lang, share < 0.05 ? 2 : 1), w - 60, y, { size: 12, weight: 600 });
    });
  },
};
