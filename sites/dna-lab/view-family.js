// Scene 4: crosses and simulated families, blood groups, family trees and traits with many genes.
import { button, card, choice, dice, slider, table } from "./controls.js?v=7178a18317";
import { ABO_CHOICES, GROUPS_ABO, TRAITS, TRAIT_IDS, binomial, bloodGroups, fit, genotypes, punnett, simulateFamilies } from "./cross.js?v=7178a18317";
import { h } from "./dom.js?v=7178a18317";
import { AXIS, DARK, GRID, INK, MUTED, SERIES, axes, box, clear, disc, hatch, line, text } from "./draw.js?v=7178a18317";
import { fill, fixed, list, percent, sig } from "./format.js?v=7178a18317";
import { MODES, PUZZLE_IDS, clash, explain, getFamily, possibleModes } from "./pedigree.js?v=7178a18317";
import { PEOPLE, population } from "./polygenic.js?v=7178a18317";

/** A fraction as text, in lowest terms: 4 of 16 → 1/4. */
export function fraction(a, b) {
  let [x, y] = [a, b];
  while (y) [x, y] = [y, x % y];
  return a === 0 ? "0" : a === b ? "1" : `${a / x}/${b / x}`;
}
/** "XNXn" → "Xᴺ Xⁿ", so that the letter that matters can be told apart from the X. */
export const nice = (genotype) => genotype.replace(/X([Nn])/g, (_, a) => (a === "N" ? "Xᴺ" : "Xⁿ"));

/* --- One mark per phenotype: a colour, a pattern and a word ------------------------------------------------------ */
const MARKS = {
  purple: ["#c79bff", "full"], white: ["#f1f2fa", "ring"], red: ["#ff7d7d", "full"], pink: ["#ffb9cf", "stripe"], whiteSnap: ["#f1f2fa", "ring"],
  bloodA: ["#5aa9ff", "full"], bloodAB: ["#3fd6b0", "stripe"], bloodB: ["#ff9d5c", "ring"], none: ["#8fa3d6", "ring"], carrier: ["#8fa3d6", "half"], condition: ["#ffd76b", "full"],
  girlUsual: ["#8fa3d6", "ring"], girlCarrier: ["#8fa3d6", "half"], girlRg: ["#ffd76b", "full"], boyUsual: ["#5fd3c4", "ring"], boyRg: ["#ff9d5c", "full"],
  roundYellow: ["#ffd76b", "full"], roundGreen: ["#3fd6b0", "full"], wrinkledYellow: ["#ffd76b", "stripe"], wrinkledGreen: ["#3fd6b0", "stripe"],
};
function mark(ctx, phenotype, x, y, r) {
  const [colour, kind] = MARKS[phenotype];
  const square = phenotype.startsWith("boy");
  const fillIt = (fillColour, stroke) => (square ? box(ctx, x - r, y - r, 2 * r, 2 * r, fillColour, { stroke, width: 1.5, r: 2 }) : disc(ctx, x, y, r, fillColour, stroke, 1.5));
  if (kind === "full") fillIt(colour, DARK);
  else fillIt("#0b1022", colour);
  if (kind === "half") {
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI / 2, 1.5 * Math.PI);
    ctx.fillStyle = colour;
    ctx.fill();
  } else if (kind === "stripe") {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.clip();
    hatch(ctx, x - r, y - r, 2 * r, 2 * r, colour, Math.max(3, r * 0.55));
    ctx.restore();
  }
}
const pheno = (t, key) => t.pheno[key];

/* --- The cross ------------------------------------------------------------------------------------------------------ */
export const cross = {
  make(settings) {
    const { trait, mother, father } = settings;
    const square = punnett(trait, mother, father);
    const sim = simulateFamilies(trait, mother, father, settings);
    const shares = Object.fromEntries(Object.entries(square.phenotypes).map(([k, n]) => [k, n / square.total]));
    return { square, sim, shares, test: fit(sim.counts, shares, sim.children), focus: TRAITS[trait].focus, trait };
  },
  look({ world, t, lang }) {
    const { square } = world;
    const parts = TRAITS[world.trait].phenotypes.filter((p) => square.phenotypes[p]).map((p) => `${pheno(t, p)} ${fraction(square.phenotypes[p], square.total)}`);
    return [t.cross.expected, `${parts.join(", ")}. ${fill(t.cross.counted, { n: fixed(world.sim.children, lang) })}`];
  },
  readings({ world, settings, t, lang }) {
    const k = t.cross;
    const p = world.shares[world.focus] ?? 0;
    return [
      ["children", fixed(world.sim.children, lang)],
      ["focusShare", `${percent(world.sim.counts[world.focus] / world.sim.children, lang)} (${fill(k.expectedShort, { n: percent(p, lang) })})`],
      ["chi", world.test.status === "one" ? "–" : fixed(world.test.x2, lang, 2)],
      ["pValue", world.test.status === "ok" ? sig(world.test.p, lang, 2) : k.testShort[world.test.status]],
      ["atLeastOne", percent(1 - binomial(settings.size, 0, p), lang)],
    ];
  },
  panel(api) {
    const { t } = api;
    const k = t.cross;
    const parent = (who) => (s) => genotypes(s.settings.trait, who).map((g) => [g, nice(g)]);
    return [
      choice(api, "trait", k.trait, () => TRAIT_IDS.map((id) => [id, k.traits[id][0]]), { onPick: (trait) => api.set({ trait, mother: TRAITS[trait].start[0], father: TRAITS[trait].start[1] }) }),
      h("div", { class: "two" }, choice(api, "mother", k.mother, parent("mother")), choice(api, "father", k.father, parent("father"))),
      dice(api, k.again, k.seed),
      slider(api, "size", (n) => fill(n === 1 ? k.sizeOne : k.size, { n })),
      slider(api, "families", (n, s) => fill(k.families, { n: fixed(n, s.lang) })),
    ];
  },
  cards({ world, settings, t, lang }) {
    const k = t.cross;
    const { square, sim, test } = world;
    const about = k.traits[world.trait];
    const order = TRAITS[world.trait].phenotypes.filter((p) => square.phenotypes[p]);
    const cells = square.rows.map((row, i) => [h("span", { class: "mono", text: nice(row) }), ...square.cells[i].map((c) => h("span", { class: "punnett-cell" }, h("b", { class: "mono", text: nice(c.genotype) }), h("span", { text: pheno(t, c.phenotype) })))]);
    const p = world.shares[world.focus] ?? 0;
    return [
      card("punnett", k.squareTitle, h("p", { text: about[1] }), table("punnett", k.squareCaption, [k.corner, ...square.columns.map((c) => nice(c))], cells, "punnett"),
        h("p", { id: "genotypes", text: `${k.genotypes}: ${Object.entries(square.genotypes).map(([g, n]) => `${nice(g)} ${fraction(n, square.total)}`).join(", ")}.` })),
      card("counts", k.countsTitle, table("counts", fill(k.countsCaption, { n: fixed(sim.children, lang) }), [k.looks, k.share, k.wanted, k.got], order.map((o) => [pheno(t, o), fraction(square.phenotypes[o], square.total), fixed(world.shares[o] * sim.children, lang, 1), fixed(sim.counts[o], lang)])),
        h("p", { id: "test", text: test.status === "ok" ? fill(test.p < 0.01 ? k.testRare : test.p < 0.05 ? k.testOdd : k.testFine, { p: percent(test.p, lang) }) : k.testNone[test.status] }), h("p", { class: "note", text: k.testNote })),
      card("families", k.familiesTitle, table("families", fill(k.familiesCaption, { what: pheno(t, world.focus), n: settings.size }), [k.perFamily, k.wantedFamilies, k.gotFamilies], sim.focus.map((n, i) => [String(i), `${fixed(binomial(settings.size, i, p) * settings.families, lang, 1)} (${percent(binomial(settings.size, i, p), lang)})`, fixed(n, lang)])), h("p", { class: "note", text: k.familiesNote })),
      card("notone", k.notOneTitle, ...k.notOne.map((words) => h("p", { text: words })), h("p", { class: "note", text: t.adviceNote })),
    ];
  },
  /** The first children, family by family. */
  draw(c, { world, settings, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const { size, families } = settings;
    const order = TRAITS[world.trait].phenotypes.filter((p) => world.square.phenotypes[p]);
    // The key, in as many rows as it needs.
    let [x, y] = [10, 13];
    for (const p of order) {
      const words = pheno(t, p);
      ctx.font = `12px system-ui, sans-serif`;
      const wide = ctx.measureText(words).width + 30;
      if (x + wide > w - 6 && x > 10) [x, y] = [10, y + 19];
      mark(ctx, p, x + 6, y, 6);
      text(ctx, words, x + 17, y, { size: 12, max: w - x - 20 });
      x += wide;
    }
    const top = y + 18;
    const r = 6.5;
    const familyWide = Math.min(size, 6) * (2 * r + 2) + 12;
    const familyHigh = Math.ceil(size / 6) * (2 * r + 2) + 9;
    const across = Math.max(1, Math.floor((w - 12) / familyWide));
    const down = Math.max(1, Math.floor((height - top - 4) / familyHigh));
    const shown = Math.min(families, across * down, Math.floor(world.sim.first.length / size));
    for (let f = 0; f < shown; f += 1) {
      const fx = 8 + (f % across) * familyWide;
      const fy = top + Math.floor(f / across) * familyHigh;
      box(ctx, fx, fy, familyWide - 5, familyHigh - 4, null, { stroke: GRID, r: 5 });
      for (let i = 0; i < size; i += 1) mark(ctx, world.sim.first[f * size + i], fx + 4 + r + (i % 6) * (2 * r + 2), fy + 3 + r + Math.floor(i / 6) * (2 * r + 2), r - 0.5);
    }
  },
  /** Expected and counted shares side by side. */
  drawSide(c, { world, t, lang }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const order = TRAITS[world.trait].phenotypes.filter((p) => world.square.phenotypes[p]);
    text(ctx, t.cross.sideTitle, 8, 11, { size: 12, weight: 600, max: w - 16 });
    const most = Math.max(...order.map((p) => Math.max(world.shares[p], world.sim.counts[p] / world.sim.children)));
    const each = (height - 24) / order.length;
    const left = Math.min(230, w * 0.44);
    const tall = Math.min(13, each / 2 - 1.5);
    const X = (v) => ((w - left - (tall < 10 ? 100 : 56)) * v) / most;
    order.forEach((p, i) => {
      const y = 21 + i * each;
      text(ctx, pheno(t, p), 8, y + tall + 0.5, { size: 12, colour: MUTED, max: left - 14 });
      const [want, got] = [world.shares[p], world.sim.counts[p] / world.sim.children];
      box(ctx, left, y, X(want), tall, null, { stroke: INK, r: 2, dash: [3, 2] });
      box(ctx, left, y + tall + 1, Math.max(1, X(got)), tall, SERIES[2], { r: 2 });
      if (tall < 10) {
        text(ctx, `${percent(want, lang)} / ${percent(got, lang)}`, left + Math.max(X(want), X(got)) + 5, y + tall, { size: 11, max: w - left - Math.max(X(want), X(got)) - 8 });
        return;
      }
      text(ctx, percent(want, lang), left + X(want) + 5, y + tall / 2, { size: 11, colour: INK });
      text(ctx, percent(got, lang), left + X(got) + 5, y + 1 + tall * 1.5, { size: 11, colour: SERIES[2] });
    });
  },
};

/* --- Blood groups ------------------------------------------------------------------------------------------------------ */
export const abo = {
  make: ({ mother, father }) => bloodGroups(mother, father),
  look({ world, t, lang }) {
    const k = t.abo;
    if (world.possible.length === 4) return [k.all, k.allText];
    const not = GROUPS_ABO.filter((g) => !world.possible.includes(g));
    return [fill(k.can, { groups: list(world.possible.map((g) => k.names[g]), lang) }), fill(k.cannot, { groups: list(not.map((g) => k.names[g]), lang) })];
  },
  readings({ world, t }) {
    return GROUPS_ABO.map((g) => [`abo${g}`, world.chances ? fraction(world.chances[g], 4) : world.possible.includes(g) ? t.abo.possible : t.abo.no]);
  },
  panel: (api) => {
    const k = api.t.abo;
    const rows = () => Object.keys(ABO_CHOICES).map((id) => [id, k.choices[id]]);
    return [h("div", { class: "two" }, choice(api, "mother", k.mother, rows), choice(api, "father", k.father, rows)), h("p", { class: "note", text: k.help })];
  },
  cards({ world, t }) {
    const k = t.abo;
    return [
      card("abo", k.tableTitle, table("abo", k.caption, [k.parents, ...GROUPS_ABO.map((g) => fill(k.group, { g: k.names[g] }))], world.pairs.slice(0, 36).map((p) => [`${k.types[p.mother]} × ${k.types[p.father]}`, ...GROUPS_ABO.map((g) => fraction(p.quarters[g], 4))])), h("p", { class: "note", text: k.tableNote })),
      card("abocare", k.careTitle, ...k.care.map((words) => h("p", { text: words })), h("p", { class: "note", text: t.adviceNote })),
    ];
  },
  draw(c, { world, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const each = w / 4;
    const r = Math.min(each * 0.3, height * 0.22);
    GROUPS_ABO.forEach((g, i) => {
      const [x, y] = [each * (i + 0.5), height * 0.42];
      const can = world.possible.includes(g);
      disc(ctx, x, y, r, can ? "#7a2230" : null, can ? "#ff9e9e" : AXIS, 2.5);
      // The marks on the surface: triangles for A, squares for B, none for O.
      const kinds = g === "O" ? [] : [...g];
      for (let k = 0; k < 10 && kinds.length; k += 1) {
        const a = (2 * Math.PI * k) / 10;
        const [mx, my] = [x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6)];
        ctx.globalAlpha = can ? 1 : 0.45;
        if (kinds[k % kinds.length] === "A") {
          ctx.beginPath();
          ctx.moveTo(mx, my - 5);
          ctx.lineTo(mx + 5, my + 4);
          ctx.lineTo(mx - 5, my + 4);
          ctx.closePath();
          ctx.fillStyle = SERIES[0];
          ctx.fill();
        } else box(ctx, mx - 4, my - 4, 8, 8, SERIES[1], { r: 1 });
        ctx.globalAlpha = 1;
      }
      text(ctx, t.abo.names[g], x, y, { size: r * 0.8, weight: 800, align: "center", colour: can ? INK : MUTED });
      const words = world.chances ? fraction(world.chances[g], 4) : can ? t.abo.possible : t.abo.no;
      text(ctx, can ? words : `✕ ${t.abo.no}`, x, height * 0.84, { size: 14, weight: 700, align: "center", colour: can ? INK : MUTED, max: each - 8 });
    });
  },
};

/* --- Family trees --------------------------------------------------------------------------------------------------------- */
export const pedigree = {
  make(settings) {
    const people = getFamily(settings.puzzle, settings.seed);
    return { people, modes: possibleModes(people), guess: new Set(), checked: false, id: `${settings.puzzle}-${settings.seed}` };
  },
  look({ world, t, lang }) {
    const k = t.pedigree;
    if (!world.checked) return [k.question, k.questionText];
    const right = MODES.every((m) => world.modes.includes(m) === world.guess.has(m));
    const names = list(world.modes.map((m) => k.modes[m][0].toLowerCase()), lang);
    return [right ? k.right : k.wrong, fill(world.modes.length === 1 ? k.answerOne : k.answer, { modes: names })];
  },
  readings({ world, t }) {
    const { people } = world;
    return [["people", String(people.length)], ["affected", String(people.filter((p) => p.shows).length)], ["unknownPeople", String(people.filter((p) => p.shows === null).length)], ["fitting", world.checked ? String(world.modes.length) : t.pedigree.hidden]];
  },
  panel(api) {
    const k = api.t.pedigree;
    const boxes = MODES.map((m) => {
      const input = h("input", { type: "checkbox", id: `mode-${m}` });
      input.addEventListener("change", () => api.act((world) => {
        world.checked = false;
        world.guess[input.checked ? "add" : "delete"](m);
      }));
      api.track((s) => {
        input.checked = s.world.guess.has(m);
      });
      return h("label", { class: "check" }, input, " ", h("span", { text: k.modes[m][0] }));
    });
    return [
      choice(api, "puzzle", k.puzzle, () => PUZZLE_IDS.map((id, i) => [id, id === "random" ? k.random : fill(k.family, { n: i + 1 })])),
      h("fieldset", { class: "modes" }, h("legend", { text: k.which }), ...boxes),
      h("div", { class: "row" }, button("check-tree", k.check, () => api.act((world) => {
        world.checked = true;
      }), "btn primary slim"), button("another", k.another, () => api.set((s) => ({ puzzle: "random", seed: s.puzzle === "random" ? (s.seed % 9999) + 1 : s.seed })))),
    ];
  },
  cards({ world, t, lang }) {
    const k = t.pedigree;
    const describe = (p) => [p.id, p.sex === "f" ? k.female : k.male, p.mother ? `${p.mother} + ${p.father}` : "–", p.shows === null ? k.notTold : p.shows ? k.shows : k.showsNot];
    const answers = world.checked ? h("dl", { class: "kinds", id: "why" }, ...MODES.flatMap((m) => {
      const fits = world.modes.includes(m);
      const trio = fits ? null : clash(world.people, m);
      const genes = fits ? explain(world.people, m) : null;
      const carriers = fits ? world.people.filter((p) => genes[p.id] > 0 && !p.shows && p.shows !== null).map((p) => p.id) : [];
      return [h("dt", { text: `${fits ? "✓" : "✕"} ${k.modes[m][0]}` }), h("dd", { text: `${fits ? (carriers.length ? fill(k.fitsCarriers, { who: list(carriers, lang) }) : k.fits) : trio ? fill(k.clash, { a: trio[0], b: trio[1], child: trio[2] }) : k.clashAll} ${fits ? "" : k.modes[m][1]}` })];
    })) : h("p", { text: k.tryFirst });
    return [
      card("why", k.whyTitle, answers, h("p", { class: "note", text: k.rules })),
      card("modes", k.modesTitle, h("dl", { class: "kinds" }, ...MODES.flatMap((m) => [h("dt", { text: k.modes[m][0] }), h("dd", { text: k.modes[m][1] })]))),
      card("tree", k.tableTitle, table("tree", k.caption, [k.person, k.sex, k.parents, k.trait], world.people.map(describe))),
    ];
  },
  draw(c, { world, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const r = Math.min(13, w / 32, height / 16);
    const X = (p) => 6 + r + (w - 12 - 2 * r) * p.x;
    const Y = (p) => 32 + r + (height - 66 - 2 * r) * (p.row / 2);
    const find = (id) => world.people.find((p) => p.id === id);
    const couples = new Map();
    for (const p of world.people) if (p.mother) couples.set(`${p.mother}+${p.father}`, [...(couples.get(`${p.mother}+${p.father}`) ?? []), p]);
    for (const [key, kids] of couples) {
      const [mother, father] = key.split("+").map(find);
      const [ax, bx, y] = [X(mother), X(father), Y(mother)];
      line(ctx, [[ax, y], [bx, y]], "#aab4dc", 2);
      const mid = (ax + bx) / 2;
      const bar = Y(kids[0]) - r - 14;
      line(ctx, [[mid, y], [mid, bar]], "#aab4dc", 2);
      line(ctx, [[Math.min(mid, ...kids.map(X)), bar], [Math.max(mid, ...kids.map(X)), bar]], "#aab4dc", 2);
      for (const kid of kids) line(ctx, [[X(kid), bar], [X(kid), Y(kid)]], "#aab4dc", 2);
    }
    for (const p of world.people) {
      const [x, y] = [X(p), Y(p)];
      const colour = p.shows ? "#ffd76b" : "#0b1022";
      if (p.sex === "m") box(ctx, x - r, y - r, 2 * r, 2 * r, colour, { stroke: INK, width: 2, r: 2 });
      else disc(ctx, x, y, r * 1.08, colour, INK, 2);
      if (p.shows === null) text(ctx, "?", x, y + 0.5, { size: r * 1.4, weight: 800, align: "center" });
      text(ctx, p.id, x, y + r + 9, { size: Math.min(11, w / 34), colour: MUTED, align: "center" });
    }
    text(ctx, t.pedigree.key, 8, 12, { size: 11, colour: MUTED, max: w - 16 });
  },
};

/* --- Many genes --------------------------------------------------------------------------------------------------------------- */
export const many = {
  make: (settings) => ({ ...population({ ...settings, env: settings.env / 100 }), genes: settings.genes, env: settings.env }),
  look({ world, t }) {
    const k = t.many;
    if (world.env === 0 && world.genes === 1) return [k.one, k.oneText];
    if (world.env === 0) return [fill(k.steps, { n: world.kinds }), k.stepsText];
    return [k.smooth, k.smoothText];
  },
  readings: ({ world, settings, lang }) => [["people", fixed(PEOPLE, lang)], ["kinds", fixed(world.kinds, lang)], ["extreme", `1 / ${sig(4 ** world.genes, lang, 3)}`], ["envShare", `${settings.env}\u00a0%`], ["within", world.env ? percent(world.bins.filter((b) => b.from > -1.0001 && b.to < 1.0001).reduce((sum, b) => sum + b.count, 0) / PEOPLE, lang, 0) : "–"]],
  panel: (api) => {
    const k = api.t.many;
    return [slider(api, "genes", (n) => fill(n === 1 ? k.gene : k.genes, { n })), slider(api, "env", (n) => fill(k.env, { n })), dice(api, k.again, api.t.cross.seed), h("p", { class: "note", text: k.help })];
  },
  cards({ world, t, lang }) {
    const k = t.many;
    return [
      card("many", k.realTitle, ...k.real.map((words) => h("p", { text: words })), h("p", { class: "note", text: k.herit })),
      card("bins", k.tableTitle, table("bins", k.caption, [k.value, k.wanted, k.got], world.bins.filter((b) => b.expected >= 0.5 || b.count).map((b) => [fixed((b.from + b.to) / 2, lang, 2), fixed(b.expected, lang, 1), fixed(b.count, lang)]))),
    ];
  },
  draw(c, { world, t, lang }) {
    const { ctx } = c;
    clear(c);
    const { bins } = world;
    const edge = Math.min(4.2, Math.max(2, -bins[0].from));
    const seen = bins.filter((b) => b.to > -edge && b.from < edge);
    const a = axes(c, { x: [-edge, edge], y: [0, Math.max(...seen.map((b) => Math.max(b.count, b.expected))) * 1.08], xName: t.many.xAxis, yName: t.many.yAxis, lang });
    for (const b of seen) {
      const [x1, x2] = [a.X(Math.max(-edge, b.from)), a.X(Math.min(edge, b.to))];
      box(ctx, x1 + 1, a.Y(b.count), Math.max(1, x2 - x1 - 2), a.bottom - a.Y(b.count), SERIES[0], { r: 2 });
    }
    line(ctx, seen.map((b) => [a.X((b.from + b.to) / 2), a.Y(b.expected)]), SERIES[1], 2.5);
    if (seen.length < 40) for (const b of seen) disc(ctx, a.X((b.from + b.to) / 2), a.Y(b.expected), 3, SERIES[1]);
  },
};
