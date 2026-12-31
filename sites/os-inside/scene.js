// The four pictures: processor, memory, locks and race. Everything also has a letter or word, not only a colour.
import { moment } from "./model.js?v=d10d2eb1d1";
import { TAU } from "./paint.js?v=d10d2eb1d1";

export const INK = Object.freeze({ stage: "#101814", box: "#1e2c25", line: "#4a6356", text: "#f1f8f4", dim: "#aec3b7", edge: "#07100b", bad: "#ff7f78", warn: "#f4be62", good: "#7ddc9f" });
export const JOBS = Object.freeze(["#7cc4ff", "#ffb65c", "#c9a2ff", "#7ddc9f", "#ff9fc0"]);
const PAGES = ["#ff9fc0", "#7cc4ff", "#ffb65c", "#c9a2ff", "#7ddc9f", "#ffe07a", "#8fe3e0", "#ff9d7d", "#b7c9ff", "#d6e88a"];
const dark = "#0b1410";
const small = (p) => p.w < 520;

export function drawCpu(p, { jobs, result, time, swap }, w) {
  p.clear(INK.stage);
  const size = small(p) ? 12 : 15;
  const left = small(p) ? 34 : 52;
  const top = small(p) ? 58 : 66;
  const row = Math.min(64, (p.h - top - 34) / jobs.length);
  const x = (t) => left + (t / result.length) * (p.w - left - 14);
  const now = Math.min(time, result.length);
  const { run, waiting } = moment(jobs, result, now);
  const names = (list) => (list.length ? list.map((i) => jobs[i][0]).join(", ") : "–");
  p.label(now >= result.length ? w.ready : `${w.cpu}: ${run === null ? "–" : run < 0 ? w.swap : jobs[run][0]}`, 14, 22, { align: "left", color: run >= 0 && run !== null ? JOBS[run] : INK.text, size: size + 2, bold: true });
  p.label(`${w.queue}: ${names(waiting)}`, p.w - 14, 22, { align: "right", color: INK.dim, size: size + 1 });
  const step = result.length > 22 ? 5 : 2;
  for (let t = 0; t <= result.length; t += step) {
    p.path([[x(t), top - 6], [x(t), top + row * jobs.length]], { stroke: INK.box, width: 1 });
    p.label(String(t), x(t), top + row * jobs.length + 16, { color: INK.dim, size: size - 1 });
  }
  result.rows.forEach((r, i) => {
    const y = top + i * row;
    p.label(r.name, left / 2, y + row / 2 - 2, { color: JOBS[i], size: size + 2, bold: true });
    const end = Math.min(now, r.end);
    if (end > r.arrive) p.rect(x(r.arrive), y + row / 2 - 4, x(end) - x(r.arrive), 4, { fill: INK.line });
    if (now >= r.arrive) p.path([[x(r.arrive), y + 3], [x(r.arrive), y + row - 7]], { stroke: INK.dim, width: 2 });
  });
  for (const s of result.slices) {
    if (s.from >= now) break;
    const to = Math.min(s.to, now);
    if (s.job < 0) p.rect(x(s.from), top - 5, x(to) - x(s.from), row * jobs.length + 3, { fill: INK.bad, alpha: 0.3 });
    else {
      const y = top + s.job * row;
      p.rect(x(s.from), y + 3, x(to) - x(s.from), row - 10, { fill: JOBS[s.job], r: 4 });
      if (x(to) - x(s.from) > 18) p.label(jobs[s.job][0], (x(s.from) + x(to)) / 2, y + row / 2 - 2, { color: dark, size, bold: true });
    }
  }
  p.path([[x(now), top - 12], [x(now), top + row * jobs.length + 2]], { stroke: INK.text, width: 2 });
  if (swap && small(p) === false) p.label(w.swapNote, p.w / 2, 22, { color: INK.bad, size });
}

export function drawMemory(p, { refs, result, step, how }, w) {
  p.clear(INK.stage);
  const size = small(p) ? 12 : 15;
  const cell = Math.min(46, (p.w - 24) / refs.length);
  const x0 = (p.w - cell * refs.length) / 2;
  p.label(w.asked, 14, 20, { align: "left", color: INK.dim, size });
  const y = 36;
  refs.forEach((page, i) => {
    const past = i <= step;
    const s = result.steps[i];
    p.rect(x0 + i * cell + 1.5, y, cell - 3, 34, { fill: past ? PAGES[page % 10] : INK.box, r: 4, alpha: past && i !== step ? 0.55 : 1, stroke: i === step ? INK.text : null, width: 2.5 });
    p.label(String(page), x0 + (i + 0.5) * cell, y + 17, { color: past ? dark : INK.dim, size, bold: true });
    if (past) p.label(s.hit ? "✓" : "✗", x0 + (i + 0.5) * cell, y + 49, { color: s.hit ? INK.good : INK.bad, size: size + 1, bold: true });
  });
  const s = result.steps[step];
  const frames = s?.frames ?? result.steps[0].frames.map(() => null);
  const n = frames.length;
  const wide = Math.min(110, (p.w - 24) / n);
  const top = y + 92;
  const high = Math.min(110, p.h - top - 74);
  const fx = (i) => p.w / 2 + (i - n / 2) * wide;
  p.label(w.memory, 14, top - 12, { align: "left", color: INK.dim, size });
  frames.forEach((page, i) => {
    const fresh = s && !s.hit && s.slot === i;
    p.rect(fx(i) + 4, top, wide - 8, high, { fill: page === null ? INK.box : PAGES[page % 10], r: 8, stroke: s?.slot === i ? (fresh ? INK.bad : INK.good) : INK.line, width: s?.slot === i ? 4 : 1.5 });
    p.label(page === null ? w.empty : String(page), fx(i) + wide / 2, top + high / 2, { color: page === null ? INK.dim : dark, size: page === null ? size - 1 : size + 12, bold: page !== null });
    if (how === "clock" && s) {
      if (s.seen[i] && page !== null) p.label("★", fx(i) + wide - 16, top + 16, { color: dark, size: size + 1 });
      if (s.hand === i) p.path([[fx(i) + wide / 2 - 9, top + high + 18], [fx(i) + wide / 2, top + high + 5], [fx(i) + wide / 2 + 9, top + high + 18]], { fill: INK.text, close: true });
    }
  });
  const line = !s ? w.press : s.hit ? w.hit.replace("{p}", s.page) : (s.out === null ? w.load : w.throw).replace("{p}", s.page).replace("{o}", s.out);
  p.label(line, p.w / 2, p.h - 26, { color: !s ? INK.dim : s.hit ? INK.good : INK.bad, size: size + 1, bold: true });
}

export function drawLocks(p, { ring }, w) {
  p.clear(INK.stage);
  const { n } = ring;
  const size = small(p) ? 13 : 16;
  const [cx, cy] = [p.w / 2, p.h / 2 + 4];
  const rx = Math.min(p.w * 0.36, 260);
  const ry = p.h * 0.36;
  const at = (k) => [cx + Math.sin((k / n) * TAU) * rx, cy - Math.cos((k / n) * TAU) * ry];
  // Locks stand between the programs: lock i to the left of program i.
  const prog = (i) => at(i + 0.25);
  const lock = (i) => at(i - 0.25);
  const arrow = (from, to, color, dash) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const d = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / d, dy / d];
    const a = [from[0] + ux * 30, from[1] + uy * 30];
    const b = [to[0] - ux * 39, to[1] - uy * 39];
    p.path([a, b], { stroke: color, width: 4, dash });
    p.path([[b[0] + ux * 9, b[1] + uy * 9], [b[0] - uy * 8, b[1] + ux * 8], [b[0] + uy * 8, b[1] - ux * 8]], { fill: color, close: true });
  };
  const stuck = ring.stuck();
  ring.locks.forEach((owner, i) => { if (owner !== null) arrow(lock(i), prog(owner), JOBS[owner]); });
  ring.programs.forEach((q, i) => { if (q.waits !== null) arrow(prog(i), lock(q.waits), stuck.includes(i) ? INK.bad : INK.warn, [7, 6]); });
  for (let i = 0; i < n; i += 1) {
    const [x, y] = lock(i);
    const owner = ring.locks[i];
    p.rect(x - 17, y - 8, 34, 27, { fill: owner === null ? INK.box : JOBS[owner], stroke: INK.dim, r: 5, width: 1.5 });
    p.path(Array.from({ length: 9 }, (_, k) => [x - Math.cos((k / 8) * Math.PI) * 10, y - 8 - Math.sin((k / 8) * Math.PI) * 13]), { stroke: owner === null ? INK.dim : JOBS[owner], width: 4 });
    p.label(String(i + 1), x, y + 6, { color: owner === null ? INK.text : dark, size, bold: true });
  }
  ring.programs.forEach((q, i) => {
    const [x, y] = prog(i);
    p.circle(x, y, 26, { fill: JOBS[i], stroke: stuck.includes(i) ? INK.bad : ring.last?.i === i ? INK.text : INK.edge, width: 4 });
    p.label("ABCDE"[i], x, y, { color: dark, size: size + 4, bold: true });
    const state = stuck.includes(i) ? w.stuck : q.waits !== null ? w.waits : q.at >= 2 ? w.works : q.at === 1 ? w.one : w.free;
    p.label(state, x, y + 39, { color: stuck.includes(i) ? INK.bad : INK.text, edge: INK.edge, size: size - 2, bold: true });
  });
  p.label(stuck.length ? w.deadlock : "", cx, cy, { color: INK.bad, edge: INK.edge, size: size + (small(p) ? 2 : 6), bold: true });
}

export function drawRace(p, { race }, w) {
  p.clear(INK.stage);
  const size = small(p) ? 12 : 15;
  const cx = p.w / 2;
  p.rect(cx - 62, 34, 124, 74, { fill: INK.box, stroke: INK.dim, r: 10, width: 2 });
  p.label(w.shared, cx, 20, { color: INK.dim, size });
  p.label(String(race.value), cx, 72, { color: INK.text, size: 40, bold: true });
  if (race.locked) p.label(race.lock === null ? w.open : w.held.replace("{p}", "AB"[race.lock]), cx, 124, { color: race.lock === null ? INK.dim : JOBS[race.lock], size, bold: true });
  const wide = Math.min(260, p.w / 2 - 16);
  race.programs.forEach((q, i) => {
    const x = i ? p.w - 12 - wide : 12;
    const top = 140;
    p.rect(x, top, wide, p.h - top - 12, { fill: INK.box, stroke: race.last?.i === i ? JOBS[i] : INK.line, r: 10, width: race.last?.i === i ? 3 : 1.5 });
    p.label(`${w.program} ${"AB"[i]}`, x + 12, top + 18, { align: "left", color: JOBS[i], size: size + 1, bold: true });
    p.label(`${q.done} / 3`, x + wide - 12, top + 18, { align: "right", color: INK.dim, size });
    p.label(`${w.own}: ${q.own ?? "–"}`, x + 12, top + 40, { align: "left", color: INK.text, size });
    const row = Math.min(28, (p.h - top - 68) / race.script.length);
    race.script.forEach((what, k) => {
      const y = top + 58 + k * row;
      const next = !q.over && q.at === k;
      if (next) p.rect(x + 6, y, wide - 12, row - 3, { fill: JOBS[i], r: 5 });
      p.label(`${next ? "▸ " : ""}${w.steps[what]}`, x + 14, y + (row - 3) / 2, { align: "left", color: next ? dark : INK.dim, size, bold: next });
    });
  });
}
