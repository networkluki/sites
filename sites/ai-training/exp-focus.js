// Experiment 5: attention. Which earlier words does a word look at?
import { percent } from "./format.js?v=9c951987c2";
import { looks } from "./focus.js?v=9c951987c2";
import { INK } from "./view.js?v=9c951987c2";

/** The words of the sentence and what kind each of them is. */
export const parts = (s, x) => [...x.words, [x.ends[s.end], s.end]];
const top = (row, self) => row.reduce((best, v, i) => (i !== self && (best < 0 || v > row[best]) ? i : best), -1);

export default {
  id: "focus",
  make: (old) => ({ end: old?.end ?? "full", at: 0, wait: 0, last: old?.last ?? 0 }),
  done: (s) => s.last > 0 && s.at >= s.last,
  step(s, dt, { x }) {
    s.last = x.words.length;
    s.wait += dt;
    if (s.wait < 1.3) return null;
    s.wait = 0;
    s.at = Math.min(s.last, s.at + 1);
    return s.at === s.last ? s.end : null;
  },
  controls: (s, { x }, ui) => [
    ui.choice("end", x.end, x.ends, () => s.end, (v) => { s.end = v; }),
    ui.choice("at", x.at, Object.fromEntries([...x.words.map((w) => w[0]), x.last].map((w, i) => [`w${i}`, w])), () => `w${s.at}`, (v) => { s.at = Number(v.slice(1)); }),
  ],
  hud(s, { t, x }) {
    const list = parts(s, x);
    const row = looks(list.map((w) => w[1]), s.at);
    const first = top(row, s.at);
    return [
      ["word", list[s.at][0], x.wordNote.replace("{n}", s.at + 1).replace("{all}", list.length)],
      ["most", first < 0 ? "–" : list[first][0], first < 0 ? x.nothing : percent(row[first], t)],
      ["self", percent(row[s.at], t), ""],
      ["hidden", String(list.length - 1 - s.at), x.hiddenNote],
    ];
  },
  say(s, { x }) {
    const kind = parts(s, x)[s.at][1];
    return x.say[kind] ?? x.say.other;
  },
  draw(p, s, { t, x }) {
    const m = p.main;
    const list = parts(s, x);
    const kinds = list.map((w) => w[1]);
    const row = looks(kinds, s.at);
    const space = (m.h - 24) / list.length;
    const left = m.x + 24;
    const mid = (i) => m.y + 12 + space * (i + 0.5);
    p.g.font = `600 ${p.font + 2}px "Space Grotesk", system-ui, sans-serif`;
    const wide = Math.max(...list.map((w) => p.g.measureText(w[0]).width));
    const x0 = left + wide + 16;
    row.forEach((v, i) => {
      if (i === s.at || v < 0.01) return;
      const bend = Math.min(m.w - wide - 130, 26 + 24 * (s.at - i));
      p.path(Array.from({ length: 25 }, (_, k) => {
        const a = (k / 24) * Math.PI;
        return [x0 + bend * Math.sin(a), mid(i) + ((mid(s.at) - mid(i)) * (1 - Math.cos(a))) / 2];
      }), { stroke: INK.ai, width: 1 + 9 * v, alpha: 0.35 + 0.6 * v });
    });
    list.forEach(([word], i) => {
      const now = i === s.at;
      const later = i > s.at;
      if (!later) {
        p.g.fillStyle = now ? INK.human : INK.ai;
        p.g.globalAlpha = now ? 0.28 : 0.1 + 0.6 * row[i];
        p.g.fillRect(left - 10, mid(i) - space * 0.4, wide + 20, space * 0.8);
        p.g.globalAlpha = 1;
        p.label(percent(row[i], t), m.x + m.w - 20, mid(i) + 5, { align: "right", box: m, color: now ? INK.human : INK.text });
      }
      p.label(word, left, mid(i) + 5, { align: "left", box: m, bold: !later, color: later ? INK.faint : INK.text, size: p.font + 2 });
    });

    // The whole table at once: one row for every word.
    const b = p.side;
    const size = Math.min(b.w - 40, b.h - 92) / list.length;
    const [gx, gy] = [b.x + (b.w - size * list.length) / 2, b.y + 60];
    p.lines(x.table, b.x + 20, b.y + 12 + p.font, b.w - 40, { color: INK.dim, size: p.font - 1, most: 2 });
    kinds.forEach((_, i) => looks(kinds, i).forEach((v, j) => {
      p.g.fillStyle = INK.grid;
      p.g.fillRect(gx + j * size + 1, gy + i * size + 1, size - 2, size - 2);
      p.g.globalAlpha = v;
      p.g.fillStyle = INK.ai;
      p.g.fillRect(gx + j * size + 1, gy + i * size + 1, size - 2, size - 2);
      p.g.globalAlpha = 1;
    }));
    p.g.strokeStyle = INK.human;
    p.g.lineWidth = 2;
    p.g.strokeRect(gx, gy + s.at * size, size * (s.at + 1), size);
  },
};
