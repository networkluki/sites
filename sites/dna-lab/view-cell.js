// Scene 3: copying DNA, dividing a cell (mitosis) and making sex cells (meiosis).
import { card, check, dice, slider, table } from "./controls.js?v=a922cbabc8";
import { h } from "./dom.js?v=a922cbabc8";
import { AXIS, BACK, DARK, INK, MUTED, SERIES, box, clear, disc, hatch, letter, line, smooth, text } from "./draw.js?v=a922cbabc8";
import { LOCI, MEIOSIS, MITOSIS, combinations, fork, forkSteps, meiosis, mitosis } from "./divide.js?v=a922cbabc8";
import { fill, fixed, plural, sig } from "./format.js?v=a922cbabc8";
import { express } from "./gene.js?v=a922cbabc8";

const whole = (world) => Math.min(world.count, Math.floor(world.pos + 1e-9));
const COPY_LETTERS = 32; // the first letters of the reader's sequence are enough to see how it works

/* --- Replication -------------------------------------------------------------------------------------------- */
export const copy = {
  rate: 1.6,
  make(_, dna) {
    const top = express(dna.seq).coding.toUpperCase().slice(0, COPY_LETTERS);
    return { top, count: forkSteps(top.length), pos: Math.min(14, forkSteps(top.length)) };
  },
  look({ world, t }) {
    const f = fork(world.top, whole(world));
    const k = t.copy;
    if (f.done) return [k.done, k.doneText];
    if (whole(world) === 0) return [k.closed, k.closedText];
    if (f.open === f.top.length) return [k.sealing, k.sealingText];
    return [fill(k.opening, { n: f.open }), k.openingText];
  },
  readings({ world, t }) {
    const f = fork(world.top, whole(world));
    return [
      ["open", `${f.open} / ${f.top.length}`],
      ["leading", plural(f.leading.length, t.gene.lettersOne, t.gene.lettersValue)],
      ["lagging", plural(f.lagging.filter(Boolean).length, t.gene.lettersOne, t.gene.lettersValue)],
      ["fragments", `${f.fragments.filter((x) => x.made).length} / ${f.fragments.length}`],
      ["primers", plural(f.lagging.filter((x) => x?.primer).length, t.gene.lettersOne, t.gene.lettersValue)],
    ];
  },
  panel: (api) => [h("p", { class: "note", text: api.t.copy.help }), h("p", { class: "note", id: "copy-legend", text: api.t.copy.legend })],
  cards: ({ t }) => [card("copy", t.copy.cardTitle, ...t.copy.card.map((words) => h("p", { text: words })))],
  draw(c, { world, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const f = fork(world.top, whole(world));
    const n = f.top.length;
    // On a narrow screen the letters keep a readable size, and the picture follows the fork.
    const size = Math.min(18, Math.max(12, (w - 40) / n));
    const fit = Math.min(n, Math.floor((w - 40) / size));
    const first = Math.max(0, Math.min(n - fit, f.open - Math.ceil(fit * 0.65)));
    const X = (i) => (w - fit * size) / 2 + (i - first + 0.5) * size;
    const mid = height * 0.5;
    const spread = Math.min(height * 0.29, 64);
    // The strands lie together to the right of the fork and apart to the left of it.
    const lift = (i) => spread * smooth((f.open - i) / 5) + size * 0.75;
    const near = size * 1.35;
    for (let i = first; i < first + fit; i += 1) {
      const [y1, y2] = [mid - lift(i), mid + lift(i)];
      if (i >= f.open) line(ctx, [[X(i), y1], [X(i), y2]], AXIS, 1.5);
      letter(ctx, f.top[i], X(i), y1, size);
      letter(ctx, f.bottom[i], X(i), y2, size);
      const back = f.lagging[i];
      if (back) {
        letter(ctx, back.base, X(i), y1 + near, size);
        box(ctx, X(i) - size / 2, y1 + near - size * 0.68, size, size * 1.36, null, { stroke: back.primer ? "#ffffff" : SERIES[1], width: back.primer ? 1.5 : 1.5, r: 3, dash: back.primer ? [2, 2] : [] });
      }
      if (i < f.leading.length) {
        letter(ctx, f.leading[i], X(i), y2 - near, size);
        box(ctx, X(i) - size / 2, y2 - near - size * 0.68, size, size * 1.36, null, { stroke: SERIES[2], width: 1.5, r: 3 });
      }
    }
    // Gaps between fragments that are not sealed yet.
    for (const x of f.fragments) if (x.made && !x.joined && x.to < n && x.to > first && x.to < first + fit) line(ctx, [[X(x.to) - size / 2, mid - lift(x.to) + near - size], [X(x.to) - size / 2, mid - lift(x.to) + near + size]], INK, 2);
    const small = { size: 11, weight: 700, colour: MUTED, align: "center" };
    text(ctx, "5′", X(first) - size / 2 - 10, mid - lift(first), small);
    text(ctx, "3′", X(first) - size / 2 - 10, mid + lift(first), small);
    text(ctx, "3′", X(first + fit - 1) + size / 2 + 10, mid - lift(first + fit - 1), small);
    text(ctx, "5′", X(first + fit - 1) + size / 2 + 10, mid + lift(first + fit - 1), small);
    text(ctx, `← ${t.copy.lagging}`, 8, 12, { size: 12, weight: 600, colour: SERIES[1], max: w - 16 });
    text(ctx, `${t.copy.leading} →`, 8, height - 11, { size: 12, weight: 600, colour: SERIES[2], max: w - 16 });
  },
};

/* --- Chromosomes in a cell --------------------------------------------------------------------------------------- */
const FROM = { m: "#ff9d5c", f: "#5aa9ff" }; // from the mother (plain) and from the father (striped)
const LENGTHS = [1, 0.8, 0.62, 0.48];
/** One chromatid: segments from top to bottom. */
function chromatid(ctx, x, y, size, pair, origins) {
  const [w, long] = [size * 0.24, size * LENGTHS[pair]];
  const top = y - long / 2;
  const each = long / LOCI;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x - w / 2, top, w, long, w / 2);
  ctx.clip();
  origins.forEach((from, i) => {
    ctx.fillStyle = FROM[from];
    ctx.fillRect(x - w / 2, top + i * each, w, each + 0.6);
    if (from === "f") hatch(ctx, x - w / 2, top + i * each, w, each + 0.6, "#0b1022aa", 5);
  });
  ctx.restore();
  box(ctx, x - w / 2, top, w, long, null, { stroke: BACK, width: 1, r: w / 2 });
}
const waist = (ctx, x, y, size, pair) => disc(ctx, x, y - size * LENGTHS[pair] * 0.08, Math.min(9, size * 0.1), DARK, INK, 1.2);
/** A chromosome with one or two chromatids side by side. */
function chromosome(ctx, x, y, size, pair, list) {
  const shift = list.length === 2 ? size * 0.15 : 0;
  list.forEach((origins, k) => chromatid(ctx, x + (k ? shift : -shift), y, size, pair, origins));
  waist(ctx, x, y, size, pair);
}
function cell(ctx, x, y, rx, ry, dash = false) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fillStyle = "#16204a";
  ctx.fill();
  ctx.strokeStyle = "#7d8bc4";
  ctx.lineWidth = 2;
  ctx.setLineDash(dash ? [4, 4] : []);
  ctx.stroke();
  ctx.setLineDash([]);
}
const nucleus = (ctx, x, y, r) => disc(ctx, x, y, r, "#1f2c61", "#5e6cab", 1.2);
const spindle = (ctx, x1, y1, x2, y2) => line(ctx, [[x1, y1], [x2, y2]], "#6b78ad", 1);
const mix = (a, b, k) => a + (b - a) * k;
/** The place of chromosome i of n in a loose ring. */
const ring = (i, n, rx, ry) => {
  const angle = (2 * Math.PI * i) / n + 0.5;
  return [Math.cos(angle) * rx, Math.sin(angle) * ry];
};
const spacing = (i, n, wide) => (n === 1 ? 0 : (i / (n - 1) - 0.5) * wide);
const stage = (stages, world) => stages[Math.min(stages.length - 1, whole(world))];
const legend = (t) => h("ul", { class: "legend" }, h("li", {}, h("span", { class: "chip mum", attrs: { "aria-hidden": "true" } }), t.cell.mum), h("li", {}, h("span", { class: "chip dad", attrs: { "aria-hidden": "true" } }), t.cell.dad));

function stepList(id, stages, words, now) {
  return h("ol", { class: "stages-list", id }, ...stages.map((s, i) => h("li", { class: i === now ? "now" : null, attrs: i === now ? { "aria-current": "step" } : {} }, h("strong", { text: words[s][0] }), ` ${words[s][1]}`)));
}

export const mitosisScene = {
  rate: 0.45,
  live: true, // the card follows the step
  make: ({ pairs }) => ({ pairs, cells: mitosis(pairs), count: MITOSIS.length - 1, pos: 3 }),
  look: ({ world, t }) => t.mitosis.stages[stage(MITOSIS, world)],
  readings({ world }) {
    const at = whole(world);
    const n = 2 * world.pairs;
    return [["chromosomes", String(at === 4 || at === 5 ? 2 * n : n)], ["dna", at === 0 || at === 6 ? String(n) : String(2 * n)], ["cells", at === 6 ? "2" : "1"]];
  },
  panel: (api) => [slider(api, "pairs", (n) => fill(api.t.cell.pairs, { n, all: 2 * n })), legend(api.t), h("p", { class: "note", text: api.t.mitosis.help })],
  cards: ({ world, t }) => [card("steps", t.mitosis.cardTitle, stepList("steps", MITOSIS, t.mitosis.stages, whole(world))), card("mito-more", t.mitosis.moreTitle, ...t.mitosis.more.map((words) => h("p", { text: words })))],
  draw(c, { world, calm }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const at = whole(world);
    const k = calm ? 0 : smooth(world.pos - at);
    const [x, y] = [w / 2, height / 2];
    const n = 2 * world.pairs;
    const size = Math.min(height * 0.34, w / (n + 3), 90);
    const list = Array.from({ length: n }, (_, i) => [i >> 1, i % 2 ? "f" : "m"]);
    const one = (from) => Array(LOCI).fill(from);
    const rx = Math.min(w * 0.42, height * 0.95);
    const ry = height * 0.45;
    if (at >= 5) {
      const part = at === 5 ? 0.65 + 0.35 * k : 1;
      const apart = rx * 0.62;
      if (at === 5) {
        for (const side of [-1, 1]) cell(ctx, x + side * apart * part, y, rx * 0.6, ry * 0.92);
        // One cell that is being pinched off: the lines inside the overlap are painted over.
        ctx.fillStyle = "#16204a";
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(x + side * apart * part, y, rx * 0.6 - 1.2, ry * 0.92 - 1.2, 0, 0, 2 * Math.PI);
          ctx.fill();
        }
      } else for (const side of [-1, 1]) cell(ctx, x + side * apart * 1.05, y, rx * 0.56, ry * 0.9);
      for (const side of [-1, 1]) {
        const cx = x + side * apart * (at === 5 ? part : 1.05);
        nucleus(ctx, cx, y, Math.min(ry * 0.68, rx * 0.37));
        list.forEach(([pair, from], i) => {
          const [dx, dy] = ring(i, n, Math.min(ry * 0.4, rx * 0.2), ry * 0.32);
          chromosome(ctx, cx + dx, y + dy, size * 0.6, pair, [one(from)]);
        });
      }
      return;
    }
    cell(ctx, x, y, rx, ry);
    const copied = at >= 1;
    if (at <= 1 || (at === 2 && k < 0.5)) nucleus(ctx, x, y, ry * 0.86);
    if (at >= 3) list.forEach((_, i) => [-1, 1].forEach((side) => spindle(ctx, x + side * rx * 0.86, y, x + (at === 4 ? side * rx * mix(0.25, 0.5, k) : 0), y + spacing(i, n, ry * (at === 4 ? 1.25 : 1.5)))));
    list.forEach(([pair, from], i) => {
      const [dx, dy] = ring(i, n, Math.min(rx * 0.55, ry * 0.95), ry * 0.42);
      const line2 = [0, spacing(i, n, ry * (at === 4 ? 1.25 : 1.5))];
      const at2 = at < 2 ? 0 : at === 2 ? k : 1;
      const [px, py] = [x + mix(dx, line2[0], at2), y + mix(dy, line2[1], at2)];
      const small = Math.min(size, at2 > 0.5 ? (ry * 1.5) / n + 14 : size);
      if (at === 4) for (const side of [-1, 1]) chromosome(ctx, px + side * mix(rx * 0.25, rx * 0.5, k), py, small, pair, [one(from)]);
      else chromosome(ctx, px, py, small, pair, copied ? [one(from), one(from)] : [one(from)]);
    });
  },
};

export const meiosisScene = {
  rate: 0.45,
  live: true,
  make: (settings) => ({ ...meiosis(settings), n: settings.pairs, crossing: settings.crossing, count: MEIOSIS.length - 1, pos: MEIOSIS.length - 1 }),
  look: ({ world, t }) => t.meiosis.stages[stage(MEIOSIS, world)],
  readings({ world, settings, lang }) {
    const at = whole(world);
    const n = 2 * world.n;
    const all = combinations(settings.n);
    return [
      ["cells", ["1", "1", "1", "1", "1", "2", "2", "2", "4"][at]],
      ["perCell", String([n, n, n, n, n, n / 2, n / 2, n, n / 2][at])],
      ["crossings", String(world.pairs.reduce((sum, p) => sum + p.crossings.length, 0))],
      ["ways", fixed(all.cell, lang)],
      ["child", sig(all.child, lang, 3)],
    ];
  },
  panel: (api) => {
    const k = api.t.meiosis;
    return [
      dice(api, k.again, k.seed), check(api, "crossing", k.crossing),
      slider(api, "pairs", (n) => fill(api.t.cell.pairs, { n, all: 2 * n })),
      slider(api, "n", (n, s) => fill(k.ways, { n, ways: fixed(combinations(n).cell, s.lang) })),
      legend(api.t), h("p", { class: "note", text: k.help }),
    ];
  },
  cards({ world, t }) {
    const k = t.meiosis;
    const names = (g) => g.map((origins) => {
      const parts = [];
      for (const from of origins) if (parts.at(-1)?.[0] === from) parts.at(-1)[1] += 1; else parts.push([from, 1]);
      return parts.map(([from, n]) => (parts.length > 1 ? `${t.cell[from === "m" ? "mumShort" : "dadShort"]} ${n}` : t.cell[from === "m" ? "mumShort" : "dadShort"])).join(" + ");
    });
    return [
      card("steps", k.cardTitle, stepList("steps", MEIOSIS, k.stages, whole(world))),
      card("sexcells", k.gametesTitle, table("gametes", fill(k.gametesCaption, { n: LOCI }), [k.gamete, ...world.pairs.map((_, i) => fill(k.pairName, { n: i + 1 }))], world.gametes.map((g, i) => [String(i + 1), ...names(g)]), "tight"), h("p", { class: "note", text: k.gametesNote })),
      card("numbers23", k.waysTitle, ...k.waysText.map((words) => h("p", { text: words }))),
      card("mtdna", k.mtTitle, ...k.mtText.map((words) => h("p", { text: words }))),
    ];
  },
  draw(c, { world, calm, t }) {
    const { ctx, w, h: height } = c;
    clear(c);
    const at = whole(world);
    const k = calm ? 0 : smooth(world.pos - at);
    const [x, y] = [w / 2, height / 2];
    const { pairs, n } = world;
    const whole2 = (from) => Array(LOCI).fill(from);
    // Before the crossing-over the chromatids are whole.
    const strandsOf = (i, half) => (at < 2 || (at === 2 && k < 0.4) ? [whole2(half ? "f" : "m"), whole2(half ? "f" : "m")] : pairs[i].chromatids.slice(2 * half, 2 * half + 2));
    const rx = Math.min(w * 0.44, height * 1.05);
    const ry = height * 0.45;
    const row = (i, high) => spacing(i, n, high);
    if (at < 5) {
      cell(ctx, x, y, rx, ry);
      const size = Math.min(height * 0.36, w / 7, at >= 3 ? (ry * 1.5) / n + 22 : 80);
      if (at < 2) nucleus(ctx, x, y, ry * 0.86);
      pairs.forEach((pair, i) => {
        for (const half of [0, 1]) {
          const side = (half === 0) !== pair.flip ? -1 : 1; // which pole it will go to
          const [dx, dy] = ring(2 * i + half, 2 * n, ry * 0.85, ry * 0.42);
          let [px, py] = [dx, dy];
          if (at === 2) {
            const [ax, ay] = [spacing(i, n, rx * 1.2) + (half ? 1 : -1) * size * 0.27, 0];
            [px, py] = [mix(dx, ax, calm ? 1 : smooth(k * 2.2)), mix(dy, ay, calm ? 1 : smooth(k * 2.2))];
          }
          if (at === 3) [px, py] = [side * size * 0.32, row(i, ry * 1.4)];
          if (at === 4) [px, py] = [side * mix(rx * 0.25, rx * 0.5, k), row(i, ry * 1.25)];
          if (at >= 3) spindle(ctx, x + side * rx * 0.88, y, x + px, y + py);
          if (at === 0) chromosome(ctx, x + px, y + py, size, i, [whole2(half ? "f" : "m")]);
          else chromosome(ctx, x + px, y + py, size, i, strandsOf(i, half));
        }
        if (at === 2 && (calm || k > 0.4)) for (const cross of pair.crossings) {
          const cx = x + spacing(i, n, rx * 1.2);
          disc(ctx, cx, y - (size * LENGTHS[i]) / 2 + ((cross.at) / LOCI) * size * LENGTHS[i], size * 0.09, null, "#ffffff", 2);
        }
      });
      return;
    }
    if (at < 8) {
      for (const pole of [0, 1]) {
        const cx = x + (pole ? 1 : -1) * w * 0.25;
        cell(ctx, cx, y, Math.min(w * 0.23, height * 0.6), ry * 0.95);
        const size = Math.min(height * 0.34, w / 10, (ry * 1.5) / n + 16);
        pairs.forEach((pair, i) => {
          const half = (pole === 0) !== pair.flip ? 0 : 1;
          const list = pair.chromatids.slice(2 * half, 2 * half + 2);
          const py = y + row(i, ry * 1.25);
          if (at < 7) chromosome(ctx, cx, py, size, i, list);
          else {
            // The upper line goes to the first sex cell of this side, the lower to the second.
            for (const second of [0, 1]) {
              const sister = (second === 1) !== pair.second[half] ? 1 : 0;
              const px = cx + (second ? 1 : -1) * mix(size * 0.3, Math.min(w * 0.12, height * 0.3), k);
              spindle(ctx, cx + (second ? 1 : -1) * Math.min(w * 0.2, height * 0.5), y, px, py);
              chromosome(ctx, px, py, size, i, [list[sister]]);
            }
          }
        });
      }
      return;
    }
    const size = Math.min(height * 0.42, (w * 0.7) / n);
    world.gametes.forEach((gamete, g) => {
      const cx = (w * (g + 0.5)) / 4;
      cell(ctx, cx, y, w * 0.115, ry * 0.8);
      gamete.forEach((origins, i) => chromosome(ctx, cx + spacing(i, n, w * 0.13), y, size, i, [origins]));
      text(ctx, String(g + 1), cx, height - 9, { size: 11, weight: 700, colour: MUTED, align: "center" });
    });
    text(ctx, t.meiosis.four, 8, 11, { size: 11, colour: MUTED, max: w - 16 });
  },
};
