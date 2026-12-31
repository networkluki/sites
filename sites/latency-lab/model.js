// A web service as events: requests arrive, wait, are served, time out and are tried again. Times in seconds.
import { dice } from "./paint.js?v=20e3c90364";

export const HIT = 0.004; // an answer from the cache
export const DEFAULTS = Object.freeze({
  load: 20, servers: 4, job: 0.12, cache: 0, limit: 0, timeout: 1.5, tries: 0, backoff: false, budget: false, drop: false, slow: 1,
});
/** Every scenario is a start and something that may happen at a certain time. */
export const SCENARIOS = Object.freeze({
  calm: { set: { load: 14 } },
  busy: { set: { load: 29, timeout: 4 } },
  full: { set: { load: 40, timeout: 3 } },
  cold: { set: { load: 70, cache: 0.75, timeout: 1.5, tries: 1 }, event: { at: 12, id: "flush" } },
  storm: { set: { load: 22, timeout: 1, tries: 3 }, event: { at: 12, id: "slow", seconds: 6 } },
  shield: { set: { load: 22, timeout: 1, tries: 3, limit: 20, backoff: true, budget: true, drop: true }, event: { at: 12, id: "slow", seconds: 6 } },
});
/** The share of requests per second that the servers could take, from what reaches them. */
export const usage = (s) => (s.load * (1 - s.cache) * s.job * s.slow) / s.servers;

/** Erlang C: the chance of having to wait with c servers when the load is a servers' worth. */
export function erlangC(c, a) {
  if (a >= c) return 1;
  let b = 1;
  for (let k = 1; k <= c; k += 1) b = (a * b) / (k + a * b);
  return b / (1 - (a / c) * (1 - b));
}
/** Mean answer time for work at the servers, when the usage is rho; Infinity when the queue never ends. */
export const meanTime = (c, job, rho) => (rho >= 1 ? Infinity : job + (erlangC(c, rho * c) * job) / (c * (1 - rho)));
/** The chance that at least one of n parts is slow when each is slow with the chance p. */
export const anySlow = (n, p) => 1 - (1 - p) ** n;

/** A heap of [time, order, run] so that events happen in order. */
function makeHeap() {
  const a = [];
  const less = (x, y) => x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  let order = 0;
  return {
    get size() { return a.length; },
    next: () => a[0]?.[0] ?? Infinity,
    push(time, run) {
      let i = a.length;
      const item = [time, (order += 1), run];
      a.push(item);
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (!less(item, a[up])) break;
        a[i] = a[up];
        i = up;
      }
      a[i] = item;
    },
    pop() {
      const top = a[0];
      const item = a.pop();
      if (!a.length) return top;
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && less(a[c + 1], a[c])) c += 1;
        if (!less(a[c], item)) break;
        a[i] = a[c];
        i = c;
      }
      a[i] = item;
      return top;
    },
  };
}

const MOST = 5000; // no computer has room for an endless queue
export const WINDOW = 8; // seconds that the numbers cover
export function makeService(settings = {}, seed = 7) {
  const random = dice(seed);
  const events = makeHeap();
  const w = {
    set: { ...DEFAULTS, ...settings }, now: 0, queue: [], busy: [], warm: 1, credit: 10, slowUntil: 0,
    count: { asked: 0, tries: 0, hits: 0, ok: 0, failed: 0, retried: 0, refused: 0, wasted: 0 },
    done: [], failures: [], attempts: [], show: [], area: 0, id: 0, onevent: null,
  };
  const wait = (mean) => -Math.log(1 - random()) * mean;
  const show = (kind, a) => {
    if (w.show.length < 400) w.show.push({ kind, at: w.now, id: a?.id ?? 0, tried: a?.request.tries ?? 1, server: a?.server ?? -1 });
  };
  const slow = () => w.set.slow * (w.now < w.slowUntil ? 5 : 1);

  function arrive() {
    events.push(w.now + wait(1 / w.set.load), arrive);
    const request = { born: w.now, tries: 0, over: false };
    w.count.asked += 1;
    w.credit = Math.min(20, w.credit + 0.1); // a budget for retries: one per ten new requests
    attempt(request);
  }
  function attempt(request) {
    request.tries += 1;
    w.count.tries += 1;
    w.attempts.push(w.now);
    const a = { id: (w.id += 1), request, dead: false, done: false, started: null, server: -1 };
    if (random() < w.set.cache * w.warm) {
      w.count.hits += 1;
      show("hit", a);
      events.push(w.now + HIT, () => answer(a));
      return;
    }
    if (w.queue.length >= (w.set.limit || MOST) && w.busy.length >= w.set.servers) {
      w.count.refused += 1;
      show("refused", a);
      again(request);
      return;
    }
    events.push(w.now + w.set.timeout, () => {
      if (a.done) return;
      a.dead = true;
      show("timeout", a);
      again(request);
    });
    w.queue.push(a);
    show("queue", a);
    serve();
  }
  function serve() {
    while (w.busy.length < w.set.servers && w.queue.length) {
      const a = w.queue.shift();
      if (a.dead && w.set.drop) continue; // nobody is waiting for it any more
      a.started = w.now;
      const taken = new Set(w.busy.map((b) => b.server));
      a.server = 0;
      while (taken.has(a.server)) a.server += 1;
      a.time = wait(w.set.job * slow());
      w.busy.push(a);
      show("serve", a);
      events.push(w.now + a.time, () => {
        w.busy.splice(w.busy.indexOf(a), 1);
        a.done = true;
        if (a.dead) {
          w.count.wasted += 1;
          show("wasted", a);
        } else answer(a);
        w.warm += (1 - w.warm) / 150; // what was fetched is put in the cache
        serve();
      });
    }
  }
  function answer(a) {
    a.done = true;
    a.request.over = true;
    w.count.ok += 1;
    w.done.push([w.now, w.now - a.request.born]);
    show("ok", a);
  }
  /** The client did not get an answer: try again or give up. */
  function again(request) {
    const { tries, backoff, budget } = w.set;
    if (request.tries <= tries && (!budget || w.credit >= 1)) {
      if (budget) w.credit -= 1;
      w.count.retried += 1;
      const delay = backoff ? random() * 0.4 * 2 ** request.tries : 0.02;
      events.push(w.now + delay, () => attempt(request));
      return;
    }
    request.over = true;
    w.count.failed += 1;
    w.failures.push(w.now);
    show("failed", { id: 0, request });
  }
  /** slow: every job takes five times as long for a while. flush: the cache is emptied. */
  w.happen = (id, seconds = 6) => {
    if (id === "slow") w.slowUntil = w.now + seconds;
    else if (id === "flush") w.warm = 0;
    w.onevent?.(id);
  };
  w.step = (dt) => {
    const end = w.now + dt;
    while (events.next() <= end) {
      const [time, , run] = events.pop();
      w.area += (time - w.now) * (w.queue.length + w.busy.length);
      w.now = time;
      run();
    }
    w.area += (end - w.now) * (w.queue.length + w.busy.length);
    w.now = end;
    const old = end - WINDOW;
    for (const [list, at] of [[w.done, (x) => x[0]], [w.failures, (x) => x], [w.attempts, (x) => x]]) {
      let i = 0;
      while (i < list.length && at(list[i]) < old) i += 1;
      if (i) list.splice(0, i);
    }
  };
  w.pending = () => events.size;
  events.push(wait(1 / w.set.load), arrive);
  return w;
}
export function percentile(sorted, p) {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : null;
}
/** What the last seconds looked like. */
export function numbers(w) {
  const span = Math.max(1, Math.min(WINDOW, w.now));
  const times = w.done.map((d) => d[1]).sort((a, b) => a - b);
  const all = times.length + w.failures.length;
  return {
    p50: percentile(times, 0.5), p95: percentile(times, 0.95), p99: percentile(times, 0.99),
    good: times.length / span, tried: w.attempts.length / span, lost: all ? w.failures.length / all : 0,
    queue: w.queue.length, dead: w.queue.filter((a) => a.dead).length, busy: w.busy.length, slow: w.now < w.slowUntil,
  };
}
