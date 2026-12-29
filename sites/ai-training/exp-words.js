// Experiment 3: a language model reads sentences and gets better at guessing the next word.
import { number, percent } from "./format.js?v=44e151c688";
import { choices, END, heat, quality, shuffled, train, vocabularyOf, write } from "./words.js?v=44e151c688";
import { dice } from "./dice.js?v=44e151c688";
import { INK } from "./view.js?v=44e151c688";

const { min } = Math;
export const MILES = [0, 1, 4, 12, 36];
const memory = new Map();
/** Everything that follows from the text and the number of read sentences. Counted once. */
export function modelOf(book, read) {
  const key = `${book.code}${read}`;
  if (!memory.has(key)) {
    const vocabulary = vocabularyOf([...book.read, ...book.fresh]);
    const model = train(shuffled(book.read).slice(0, read));
    memory.set(key, { vocabulary, model, quality: quality(model, vocabulary, book.fresh) });
  }
  return memory.get(key);
}
const sentence = (words) => `${words[0][0].toUpperCase()}${words.join(" ").slice(1)}.`;
/** What the model writes after a number of sentences, with the chosen first word and temperature. */
export function sample(s, book, read) {
  const { model, vocabulary } = modelOf(book, read);
  return sentence(write(model, vocabulary, book.starts[s.start], s.temperature, dice(s.round * 31 + read)));
}
const best = (s, book) => {
  const { model, vocabulary } = modelOf(book, s.read);
  const p = heat(choices(model, vocabulary, [book.starts[s.start]]), s.temperature);
  return vocabulary.map((word, i) => [word === END ? "■" : word, p[i]]).sort((a, b) => b[1] - a[1]);
};

export default {
  id: "words",
  make: (old) => ({ read: 0, wait: 0, start: old?.start ?? "a", temperature: old?.temperature ?? 0.7, round: old?.round ?? 1 }),
  done: (s) => s.read >= MILES.at(-1),
  step(s, dt) {
    s.wait += dt;
    if (s.wait < 0.45) return null;
    s.wait = 0;
    s.read += 1;
    return this.done(s) ? "end" : null;
  },
  controls: (s, { t, x }, ui) => [
    ui.slider("read", x.read, { min: 0, max: MILES.at(-1), step: 1, value: () => s.read, text: (v) => number(v, t), set: (v) => { s.read = v; } }),
    ui.choice("start", x.start, x.book.starts, () => s.start, (v) => { s.start = v; }),
    ui.slider("temperature", x.temperature, { min: 0, max: 2, step: 0.1, value: () => s.temperature, text: (v) => `${number(v, t)} – ${x.heats[v < 0.35 ? 0 : v < 1.15 ? 1 : 2]}`, set: (v) => { s.temperature = v; } }),
    ui.action("again", () => x.again, () => { s.round += 1; }),
  ],
  hud(s, { t, x }) {
    const m = modelOf(x.book, s.read);
    const [word, chance] = best(s, x.book)[0];
    return [
      ["read", number(s.read, t), x.of.replace("{n}", MILES.at(-1))],
      ["known", number(m.model.words.size, t), x.of.replace("{n}", m.vocabulary.length)],
      ["quality", percent(m.quality, t, 1), x.qualityNote],
      ["top", s.read ? word : "?", s.read ? x.chance.replace("{n}", percent(chance, t)) : x.even],
    ];
  },
  say: (s, { x }) => `${x.writes} ”${sample(s, x.book, s.read)}”`,
  draw(p, s, { t, x }) {
    const m = p.main;
    const rows = [...MILES.filter((n) => n < s.read), s.read];
    const space = (m.h - 20) / MILES.length;
    rows.slice(-MILES.length).forEach((n, i) => {
      const y = m.y + 14 + i * space;
      const now = n === s.read;
      p.label(x.after.replace("{n}", number(n, t)), m.x + 20, y + p.font, { align: "left", color: INK.dim, box: m, size: p.font - 1 });
      p.lines(sample(s, x.book, n), m.x + 20, y + p.font * 2.5, m.w - 40, { color: now ? INK.human : INK.text, bold: now, most: Math.max(1, Math.floor((space - p.font * 1.6) / (p.font * 1.35))) });
    });
    const b = p.side;
    p.lines(x.guess.replace("{word}", x.book.starts[s.start]), b.x + 20, b.y + 14 + p.font, b.w - 40, { color: INK.dim, most: 2 });
    const list = best(s, x.book).slice(0, 6);
    const step = (b.h - 70) / list.length;
    list.forEach(([word, chance], i) => {
      const y = b.y + 58 + i * step;
      p.label(word, b.x + 20, y + p.font - 2, { align: "left", box: b, bold: i === 0 });
      p.label(percent(chance, t), b.x + b.w - 20, y + p.font - 2, { align: "right", box: b, color: INK.dim });
      p.g.fillStyle = INK.grid;
      p.g.fillRect(b.x + 20, y + p.font + 4, b.w - 40, min(12, step * 0.25));
      p.g.fillStyle = INK.ai;
      p.g.fillRect(b.x + 20, y + p.font + 4, (b.w - 40) * chance, min(12, step * 0.25));
    });
  },
};
