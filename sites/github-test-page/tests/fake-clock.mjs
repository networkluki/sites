// A hand-driven clock for the runner tests: setTimeout/clearTimeout/now that
// only move when the test calls advance().

/** Let pending promise callbacks run (several rounds of microtasks). */
export async function flush(rounds = 20) {
  for (let i = 0; i < rounds; i += 1) await Promise.resolve();
}

export function createFakeClock(start = 1000) {
  let time = start;
  let nextId = 1;
  const timers = new Map(); // id -> { at, fn, order }

  const clock = {
    now: () => time,
    setTimeout(fn, ms) {
      const id = nextId;
      nextId += 1;
      timers.set(id, { at: time + Math.max(0, Number(ms) || 0), fn, order: id });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    get pending() {
      return timers.size;
    },
    /** Move time forward, firing due timers in order and flushing promises after each. */
    async advance(ms) {
      const target = time + ms;
      for (;;) {
        await flush();
        const due = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at || a[1].order - b[1].order);
        if (!due.length) break;
        const [id, timer] = due[0];
        timers.delete(id);
        time = timer.at;
        timer.fn();
      }
      time = target;
      await flush();
    },
  };
  clock.timers = { setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout };
  return clock;
}

/** A promise with its resolve/reject exposed. */
export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
