// Experiment 6: you are the teacher. The model only hears which answer you liked better.
import { percent } from "./format.js?v=9c951987c2";
import { finalAnswer, guess, learnFrom, PAIRS, prefers, TRAITS } from "./teach.js?v=9c951987c2";
import { INK } from "./view.js?v=9c951987c2";

const over = (s) => s.picks.length >= PAIRS.length;
export function pick(s, i) {
  if (over(s)) return null;
  const pair = PAIRS[s.picks.length];
  s.hits.push(guess(s.weights, pair) > 0.5 === (i === 0));
  s.weights = learnFrom(s.weights, pair, i);
  s.picks.push(i);
  return over(s) ? "end" : null;
}
const known = (s) => TRAITS.map((t, i) => [t, s.weights[i]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];

export default {
  id: "teach",
  make: (old) => ({ teacher: old?.teacher ?? "you", weights: TRAITS.map(() => 0), picks: [], hits: [], wait: 0 }),
  still: (s) => s.teacher === "you",
  done: over,
  step(s, dt) {
    if (s.teacher === "you") return null; // the clock never answers for you
    s.wait += dt;
    if (s.wait < 1.4) return null;
    s.wait = 0;
    return pick(s, prefers(s.teacher, PAIRS[s.picks.length]));
  },
  controls(s, { x, again, tell }, ui) {
    const now = () => Math.min(s.picks.length, PAIRS.length - 1);
    const answer = (i) => ui.action(`answer-${i}`, () => x.pairs[now()][1 + i], () => {
      const event = pick(s, i);
      if (event) tell(event);
    }, () => over(s) || s.teacher !== "you", "answer-card");
    return [
      ui.choice("teacher", x.teacher, x.teachers, () => s.teacher, (v) => { s.teacher = v; again(); }),
      ui.note("question", () => (over(s) ? `${x.test} ”${x.final.question}”` : `${x.question.replace("{n}", s.picks.length + 1).replace("{all}", PAIRS.length)} ”${x.pairs[now()][0]}”`)),
      ui.only(() => !over(s), answer(0), answer(1)),
      ui.note("final", () => (over(s) ? `${x.answers} ”${x.final.answers[finalAnswer(s.weights)]}”` : "")),
    ];
  },
  hud(s, { t, x }) {
    const [trait, w] = known(s);
    const late = s.hits.slice(-5);
    return [
      ["picks", String(s.picks.length), x.of.replace("{n}", PAIRS.length)],
      ["trait", w ? x.traits[trait] : "–", w ? x[w > 0 ? "likes" : "avoids"] : x.nothing],
      ["hits", late.length ? percent(late.filter(Boolean).length / late.length, t) : "–", x.hitsNote],
      ["next", over(s) ? "–" : percent(Math.max(guess(s.weights, PAIRS[s.picks.length]), 1 - guess(s.weights, PAIRS[s.picks.length])), t), x.nextNote],
    ];
  },
  say(s, { x }) {
    if (over(s)) return x.say.results[finalAnswer(s.weights)];
    return s.picks.length ? x.say.learning : x.say.start;
  },
  draw(p, s, { x }) {
    const m = p.main;
    const space = (m.h - 48) / TRAITS.length;
    const mid = m.x + m.w / 2;
    const half = m.w / 2 - 28;
    p.label(x.minus, m.x + 20, m.y + 14 + p.font, { align: "left", color: INK.ai, box: m, size: p.font - 1 });
    p.label(x.plus, m.x + m.w - 20, m.y + 14 + p.font, { align: "right", color: INK.human, box: m, size: p.font - 1 });
    TRAITS.forEach((trait, i) => {
      const y = m.y + 44 + i * space;
      const w = Math.max(-1, Math.min(1, s.weights[i] / 2.4));
      const tall = Math.min(26, space * 0.35);
      p.label(x.traits[trait], mid, y + p.font, { box: m, bold: true });
      p.g.fillStyle = INK.grid;
      p.g.fillRect(mid - half, y + p.font + 8, half * 2, tall);
      p.g.fillStyle = w > 0 ? INK.human : INK.ai;
      p.g.fillRect(w > 0 ? mid : mid + half * w, y + p.font + 8, Math.abs(half * w), tall);
    });
    p.path([[mid, m.y + 44], [mid, m.y + m.h - 8]], { stroke: INK.dim, width: 1, dash: [3, 4] });

    const b = p.side;
    p.lines(x.dots, b.x + 20, b.y + 14 + p.font, b.w - 40, { color: INK.dim, size: p.font - 1, most: 3 });
    const gap = (b.w - 40) / 5;
    const r = Math.min(gap * 0.32, 22);
    PAIRS.forEach((_, i) => {
      const [cx, cy] = [b.x + 20 + gap * ((i % 5) + 0.5), b.y + b.h * (i < 5 ? 0.45 : 0.75)];
      if (i >= s.hits.length) p.circle(cx, cy, r, { stroke: INK.grid, width: 2 });
      else {
        p.circle(cx, cy, r, { fill: s.hits[i] ? INK.good : INK.bad });
        p.mark(s.hits[i] ? "✓" : "✗", cx, cy, r * 1.2);
      }
    });
  },
};
