// What an operating system decides: who gets the processor, what stays in memory and who may take a lock.
import { dice } from "./paint.js?v=d10d2eb1d1";

// ---- The processor --------------------------------------------------------------------------------

/** [name, arrives, needs, priority]; priority 1 goes first. */
export const JOBS = Object.freeze({
  mixed: [["A", 0, 7, 3], ["B", 2, 4, 1], ["C", 4, 1, 4], ["D", 5, 4, 2]],
  convoy: [["A", 0, 14, 2], ["B", 1, 2, 3], ["C", 2, 1, 1], ["D", 3, 3, 4]],
  short: [["A", 0, 3, 4], ["B", 0, 6, 1], ["C", 1, 2, 3], ["D", 2, 5, 2], ["E", 6, 2, 1]],
  starve: [["A", 0, 5, 5], ["B", 1, 4, 1], ["C", 4, 4, 1], ["D", 8, 4, 1], ["E", 12, 4, 1]],
});
export const PLANS = Object.freeze(["fcfs", "sjf", "srtf", "rr", "priority"]);
export function randomJobs(seed) {
  const random = dice(seed);
  const n = 4 + Math.floor(random() * 2);
  return Array.from({ length: n }, (_, i) => ["ABCDE"[i], i ? Math.floor(random() * 9) : 0, 1 + Math.floor(random() * 8), 1 + Math.floor(random() * 5)]).sort((a, b) => a[1] - b[1]).map((j, i) => ["ABCDE"[i], ...j.slice(1)]);
}
/**
 * Runs the jobs and gives slices [{ job, from, to }] where job -1 is a switch, and the times per job.
 * swap is what it costs to change job.
 */
export function plan(jobs, how, quantum = 2, swap = 0) {
  const p = jobs.map(([name, arrive, need, rank], i) => ({ i, name, arrive, need, rank, left: need, start: null, end: null }));
  const slices = [];
  const ready = [];
  let time = 0;
  let now = null;
  let used = 0;
  let next = 0;
  let last = null;
  const come = () => {
    while (next < p.length && p[next].arrive <= time) {
      ready.push(p[next]);
      next += 1;
    }
  };
  const better = {
    fcfs: () => 0, rr: () => 0, sjf: (a, b) => a.need - b.need, srtf: (a, b) => a.left - b.left, priority: (a, b) => a.rank - b.rank,
  }[how];
  const pick = () => {
    let best = 0;
    for (let k = 1; k < ready.length; k += 1) if (better(ready[k], ready[best]) < 0) best = k;
    return ready.splice(best, 1)[0];
  };
  const add = (job) => {
    const s = slices.at(-1);
    if (s?.job === job && s.to === time) s.to += 1;
    else slices.push({ job, from: time, to: time + 1 });
  };
  while (p.some((j) => j.left > 0) && time < 1000) {
    come();
    if (now && now.left === 0) now = null;
    if (now && how === "rr" && used >= quantum && ready.length) {
      ready.push(now);
      now = null;
    }
    if (now && (how === "srtf" || how === "priority") && ready.some((j) => better(j, now) < 0)) {
      ready.unshift(now);
      now = null;
    }
    if (!now && ready.length) {
      now = pick();
      used = 0;
      if (swap && last !== null && last !== now) {
        for (let k = 0; k < swap; k += 1) {
          add(-1);
          time += 1;
        }
        come();
      }
      last = now;
    }
    if (now) {
      now.start ??= time;
      add(now.i);
      now.left -= 1;
      used += 1;
      if (now.left === 0) now.end = time + 1;
    }
    time += 1;
  }
  const rows = p.map((j) => ({ name: j.name, arrive: j.arrive, need: j.need, rank: j.rank, start: j.start, end: j.end, wait: j.end - j.arrive - j.need, response: j.start - j.arrive, turnaround: j.end - j.arrive }));
  const mean = (key) => rows.reduce((s, r) => s + r[key], 0) / rows.length;
  const work = slices.filter((s) => s.job >= 0);
  const switches = work.slice(1).filter((s, i) => s.job !== work[i].job).length;
  return { slices, rows, length: Math.max(...rows.map((r) => r.end)), wait: mean("wait"), response: mean("response"), worst: Math.max(...rows.map((r) => r.wait)), switches };
}
/** Who is running and who waits at a time. */
export function moment(jobs, result, time) {
  const run = result.slices.find((s) => s.from <= time && time < s.to)?.job ?? null;
  const waiting = result.rows.flatMap((r, i) => (r.arrive <= time && r.end > time && i !== run ? [i] : []));
  return { run, waiting, done: result.rows.filter((r) => r.end <= time).length };
}

// ---- Memory ---------------------------------------------------------------------------------------

export const REFS = Object.freeze({
  belady: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
  loop: [1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5],
  work: [1, 2, 1, 3, 1, 2, 4, 1, 2, 1, 7, 8, 7, 9, 7, 8, 7, 8, 9, 7],
  mixed: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1],
});
export const SWAPS = Object.freeze(["fifo", "lru", "clock", "opt"]);
/** Every step: which page was asked for, whether it was there, what was thrown out and what is in the frames. */
export function pages(refs, count, how) {
  const frames = Array(count).fill(null);
  const since = Array(count).fill(0); // when it was loaded (fifo) or used (lru)
  const seen = Array(count).fill(false); // the clock's bit
  let hand = 0;
  let faults = 0;
  const steps = refs.map((page, t) => {
    const at = frames.indexOf(page);
    if (at >= 0) {
      seen[at] = true;
      if (how === "lru") since[at] = t;
      return { page, hit: true, slot: at, out: null, frames: [...frames], hand, seen: [...seen] };
    }
    faults += 1;
    let slot = frames.indexOf(null);
    if (slot < 0 && how === "clock") {
      while (seen[hand]) {
        seen[hand] = false;
        hand = (hand + 1) % count;
      }
      slot = hand;
    } else if (slot < 0 && how === "opt") {
      const until = frames.map((f) => {
        const k = refs.indexOf(f, t + 1);
        return k < 0 ? Infinity : k;
      });
      slot = until.indexOf(Math.max(...until));
    } else if (slot < 0) slot = since.indexOf(Math.min(...since));
    const out = frames[slot];
    frames[slot] = page;
    since[slot] = t;
    seen[slot] = true;
    if (how === "clock") hand = (slot + 1) % count;
    return { page, hit: false, slot, out, frames: [...frames], hand, seen: [...seen] };
  });
  return { steps, faults };
}

// ---- Locks ----------------------------------------------------------------------------------------

export const FIXES = Object.freeze(["none", "order", "try"]);
/** n programs in a ring that each need the lock on their left and on their right. */
export function makeRing(n = 2, fix = "none") {
  const w = { n, fix, locks: Array(n).fill(null), programs: Array.from({ length: n }, () => ({ at: 0, done: 0, waits: null, backed: 0 })), last: null };
  const wants = (i) => {
    const pair = [i, (i + 1) % n];
    return fix === "order" ? pair.sort((a, b) => a - b) : pair;
  };
  w.wants = wants;
  /** Program i takes one step: 0 takes the first lock, 1 the second, 2–3 works, 4 lets go. */
  w.step = (i) => {
    const p = w.programs[i];
    const [a, b] = wants(i);
    if (p.at < 2) {
      const lock = p.at === 0 ? a : b;
      if (w.locks[lock] !== null) {
        if (fix === "try" && p.at === 1) {
          w.locks[a] = null;
          Object.assign(p, { at: 0, waits: null, backed: p.backed + 1 });
          return (w.last = { i, what: "back", lock: a });
        }
        const again = p.waits === lock;
        p.waits = lock;
        return (w.last = { i, what: again ? "still" : "wait", lock });
      }
      w.locks[lock] = i;
      p.waits = null;
      p.at += 1;
      return (w.last = { i, what: "take", lock });
    }
    if (p.at < 4) {
      p.at += 1;
      return (w.last = { i, what: "work", lock: null });
    }
    w.locks[a] = null;
    w.locks[b] = null;
    p.at = 0;
    p.done += 1;
    return (w.last = { i, what: "free", lock: null });
  };
  /** The programs that wait for each other in a circle, or nothing. */
  w.stuck = () => {
    for (let i = 0; i < n; i += 1) {
      const path = [];
      let k = i;
      while (k !== null && !path.includes(k)) {
        path.push(k);
        k = w.programs[k].waits === null ? null : w.locks[w.programs[k].waits];
      }
      if (k !== null) return path.slice(path.indexOf(k));
    }
    return [];
  };
  return w;
}

// ---- A race ---------------------------------------------------------------------------------------

export const TIMES = 3; // how many times each program adds one
export function makeRace(locked = false) {
  const script = locked ? ["lock", "read", "add", "write", "free"] : ["read", "add", "write"];
  const w = { locked, script, value: 0, lock: null, last: null, programs: [0, 1].map(() => ({ at: 0, own: null, done: 0, over: false })) };
  w.step = (i) => {
    const p = w.programs[i];
    if (p.over) return null;
    const what = script[p.at];
    if (what === "lock" && w.lock !== null) return (w.last = { i, what: "wait" });
    if (what === "lock") w.lock = i;
    else if (what === "read") p.own = w.value;
    else if (what === "add") p.own += 1;
    else if (what === "write") w.value = p.own;
    else w.lock = null;
    p.at += 1;
    if (p.at === script.length) {
      p.at = 0;
      p.done += 1;
      p.over = p.done === TIMES;
    }
    return (w.last = { i, what });
  };
  w.over = () => w.programs.every((p) => p.over);
  return w;
}
/** How often every result comes when the programs take turns at random. */
export function manyRaces(count, locked, seed = 5) {
  const random = dice(seed);
  const results = Array(2 * TIMES + 1).fill(0);
  for (let k = 0; k < count; k += 1) {
    const w = makeRace(locked);
    while (!w.over()) w.step(random() < 0.5 ? 0 : 1);
    results[w.value] += 1;
  }
  return results;
}
