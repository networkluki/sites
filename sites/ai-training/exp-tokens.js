// Experiment 3: how a language model takes in text as tokens, and how it uses them to write.
import { dice } from "./dice.js?v=9c951987c2";
import { fill, number, percent } from "./format.js?v=9c951987c2";
import { BYTES, decode, encode, guessNext, learnPairs, pickFrom, show, SIZE, STOP, vectors } from "./tokens.js?v=9c951987c2";
import { INK } from "./view.js?v=9c951987c2";

const { floor, max, min } = Math;
export const PAIRS = 100;
export const MOST = 40; // written tokens
export const LENGTH = 40; // characters in the box
const STAGES = 4; // text, tokens, numbers, lists of numbers, next token

const memory = new Map();
const once = (key, make) => {
  if (!memory.has(key)) memory.set(key, make());
  return memory.get(key);
};
/** What the tokenizer and the model know after joining n pairs. Worked out once per language and n. */
const knowledge = (book, n) => once(`${book.code}${n}`, () => {
  const texts = book.read.map((s) => `${s}.`);
  const pairs = once(book.code, () => learnPairs(texts, PAIRS)).slice(0, n);
  const streams = texts.map((s) => encode(s, pairs));
  return { pairs, streams, vectors: vectors(streams) };
});
export const textOf = (s, x) => (s.text ?? x.examples[s.example]).trimEnd();
let latest = { key: null };
/** Everything that is shown. Only the last answer is kept, because the text can be anything. */
export function look(s, { t, x }) {
  if (s.code !== t.code) Object.assign(s, { code: t.code, extra: [], ended: false }); // another language has other tokens
  const key = JSON.stringify([t.code, s.pairs, s.window, textOf(s, x), s.extra]);
  if (latest.key === key) return latest;
  const k = knowledge(t.exp.words.book, s.pairs);
  const own = encode(textOf(s, x), k.pairs);
  const ids = [...own, ...s.extra];
  latest = { key, ...k, own, ids, next: guessNext(k.streams, ids, s.window), written: decode(ids, k.pairs) };
  return latest;
}
/** One step on the way: first the text is taken in, then one token is written at a time. */
export function advance(s, ctx) {
  const v = look(s, ctx);
  if (s.ended || !v.own.length) return null;
  if (s.stage < STAGES) s.stage += 1;
  else {
    if (v.ids.at(-1) !== STOP) s.extra.push(pickFrom(v.next.list, dice(s.round * 97 + s.extra.length)()));
    s.ended = [...v.own, ...s.extra].at(-1) === STOP || s.extra.length >= MOST;
  }
  return s.ended ? "end" : null;
}
const change = (s, values) => Object.assign(s, { extra: [], ended: false, wait: 0, stage: max(s.stage, STAGES - 1) }, values);

export default {
  id: "tokens",
  make: (old) => ({ example: old?.example ?? "a", text: old?.text ?? null, pairs: old?.pairs ?? 60, window: old?.window ?? 6, round: (old?.round ?? 0) + 1, stage: 0, extra: [], ended: false, wait: 0, code: "" }),
  done: (s) => s.ended,
  step(s, dt, ctx) {
    s.wait += dt;
    if (s.wait < (s.stage < STAGES ? 1.3 : 0.7)) return null;
    s.wait = 0;
    return advance(s, ctx);
  },
  controls: (s, ctx, ui) => {
    const { t, x, tell } = ctx;
    return [
      ui.text("text", x.text, { most: LENGTH, value: () => s.text ?? x.examples[s.example], set: (v) => change(s, { text: v.normalize("NFC") }) }),
      ui.choice("example", x.example, x.names, () => (s.text === null ? s.example : ""), (v) => change(s, { example: v, text: null })),
      ui.slider("pairs", x.pairs, { min: 0, max: PAIRS, step: 5, value: () => s.pairs, text: (v) => number(v, t), set: (v) => change(s, { pairs: v }) }),
      ui.slider("window", x.window, { min: 1, max: 12, step: 1, value: () => s.window, text: (v) => number(v, t), set: (v) => change(s, { window: v }) }),
      ui.action("one", () => x.one, () => {
        const event = advance(s, ctx);
        if (event) tell(event);
      }, () => s.ended || !look(s, ctx).own.length),
      ui.note("list", () => {
        const v = look(s, ctx);
        return v.ids.length ? `${x.list} ${v.ids.map((id) => `${show(id, v.pairs)} = ${id}`).join(", ")}` : x.empty;
      }, false),
    ];
  },
  hud(s, ctx) {
    const { t, x } = ctx;
    const v = look(s, ctx);
    const seen = min(s.window, v.ids.length);
    return [
      ["count", number(v.ids.length, t), fill(x.letters, { n: [...v.written].length })],
      ["seen", fill(x.of, { n: seen, all: v.ids.length }), seen < v.ids.length ? x.forgets : x.fits],
      ["used", number(v.next.used, t), x.usedNote],
      ["size", number(BYTES + s.pairs, t), x.sizeNote],
    ];
  },
  say(s, ctx) {
    const { x } = ctx;
    const v = look(s, ctx);
    if (!v.own.length) return x.empty;
    if (s.ended) return s.extra.length >= MOST ? x.full : fill(s.extra.length ? x.finished : x.already, { text: v.written });
    return s.extra.length ? fill(x.writing, { text: v.written }) : x.stages[s.stage];
  },
  draw(p, s, ctx) {
    const { t, x } = ctx;
    const v = look(s, ctx);
    const { g } = p;
    const m = p.main;
    const small = p.font - 2;
    const [left, right] = [m.x + 20, m.x + m.w - 16];
    p.label(x.inText, left, m.y + 12 + small, { align: "left", color: INK.dim, size: small, box: m });
    p.lines(v.written || "…", left, m.y + 18 + small + p.font, m.w - 40, { most: 2, bold: true });
    const top = m.y + 32 + small + p.font * 2.6;
    if (s.stage > 0) {
      // One card per token: the piece of text, its number, and its list of numbers as colours.
      p.label(x.inTokens[min(s.stage, 3) - 1], left, top + small, { align: "left", color: INK.dim, size: small, box: m });
      const start = top + small + 10;
      // The cards are as large as the space allows. When not even small ones fit, the first rows are left out.
      const cards = [1.8, 1.5, 1.25, 1].reduce((done, scale) => {
        if (done?.rows.length <= done?.fit) return done;
        const big = p.font * scale;
        const tall = 14 + big + (s.stage > 1 ? small * scale + 6 : 0) + (s.stage > 2 ? 14 : 0);
        const rows = [[]];
        let used = left;
        g.font = `600 ${big}px "Space Grotesk", system-ui, sans-serif`;
        v.ids.forEach((id, i) => {
          const name = show(id, v.pairs);
          const w = max(g.measureText(name).width, small * scale * 2) + 16;
          if (used + w > right && rows.at(-1).length) {
            rows.push([]);
            used = left;
          }
          rows.at(-1).push({ id, i, name, w, x: used });
          used += w + 6;
        });
        return { scale, big, tall, rows, fit: max(1, floor((m.y + m.h - 8 - start) / (tall + 8))) };
      }, null);
      const { big, tall, rows, fit } = cards;
      const under = small * cards.scale;
      const firstSeen = v.ids.length - s.window;
      const firstUsed = v.ids.length - v.next.used;
      rows.slice(-fit).forEach((row, r) => row.forEach((c) => {
        const y = start + r * (tall + 8);
        const fresh = c.i >= v.own.length;
        const known = s.stage < STAGES || c.i >= firstSeen;
        const ink = fresh ? INK.human : INK.ai;
        g.globalAlpha = known ? 0.3 : 0.08;
        g.fillStyle = ink;
        g.fillRect(c.x, y, c.w, tall);
        g.globalAlpha = 1;
        if (s.stage === STAGES && c.i >= firstUsed && !s.ended) {
          g.strokeStyle = INK.good;
          g.lineWidth = 2;
          g.strokeRect(c.x, y, c.w, tall);
        }
        p.label(c.name, c.x + 8, y + big + 3, { align: "left", bold: true, size: big, box: m, edge: false, color: known ? INK.text : INK.faint });
        if (s.stage > 1) p.label(String(c.id), c.x + 8, y + big + under + 8, { align: "left", size: under, box: m, edge: false, color: known ? ink : INK.faint });
        if (s.stage > 2) {
          const list = v.vectors.get(c.id) ?? Array(SIZE).fill(0);
          const cell = (c.w - 12) / SIZE;
          list.forEach((n, k) => {
            g.fillStyle = INK.grid;
            g.fillRect(c.x + 6 + k * cell, y + tall - 13, cell - 1, 8);
            g.fillStyle = n > 0 ? INK.human : INK.ai;
            g.globalAlpha = Math.abs(n) * (known ? 1 : 0.35);
            g.fillRect(c.x + 6 + k * cell, y + tall - 13, cell - 1, 8);
            g.globalAlpha = 1;
          });
        }
      }));
    }

    const b = p.side;
    p.lines(s.stage === STAGES && !s.ended ? x.guess : s.ended ? x.stopped : x.wait, b.x + 20, b.y + 12 + p.font, b.w - 40, { color: INK.dim, size: p.font - 1, most: 3 });
    if (s.stage < STAGES || s.ended || !v.own.length) return;
    const list = v.next.list.slice(0, 6);
    const space = min(72, (b.h - 70) / 6);
    list.forEach(([id, chance], i) => {
      const y = b.y + 60 + i * space;
      p.label(`${id === STOP ? x.stop : show(id, v.pairs)}  = ${id}`, b.x + 20, y + p.font - 2, { align: "left", box: b, bold: i === 0 });
      p.label(percent(chance, t), b.x + b.w - 20, y + p.font - 2, { align: "right", box: b, color: INK.dim });
      g.fillStyle = INK.grid;
      g.fillRect(b.x + 20, y + p.font + 4, b.w - 40, min(12, space * 0.25));
      g.fillStyle = INK.ai;
      g.fillRect(b.x + 20, y + p.font + 4, (b.w - 40) * chance, min(12, space * 0.25));
    });
  },
};
