// A small job runner: limited concurrency, a timeout per job and cancel.
//
// Pure module. Timers and the clock are injected so tests can drive time by
// hand; by default the global setTimeout/clearTimeout and performance.now()
// are used.

export const LIMITS = Object.freeze({ minConcurrency: 1, maxConcurrency: 16, minTimeoutMs: 1, maxTimeoutMs: 120_000 });

/** Reason passed to a job's AbortSignal when its time is up. */
export class TimeoutError extends Error {
  constructor(ms) {
    super(`timed out after ${ms} ms`);
    this.name = "TimeoutError";
    this.timeoutMs = ms;
  }
}

/** Reason passed to a job's AbortSignal when the whole run is cancelled. */
export class CancelledError extends Error {
  constructor() {
    super("cancelled");
    this.name = "CancelledError";
  }
}

const defaultTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
};
const defaultNow = () => globalThis.performance.now();

function checkOptions({ concurrency, timeoutMs }) {
  if (!Number.isInteger(concurrency) || concurrency < LIMITS.minConcurrency || concurrency > LIMITS.maxConcurrency) {
    throw new RangeError(`concurrency must be an integer from ${LIMITS.minConcurrency} to ${LIMITS.maxConcurrency}`);
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs < LIMITS.minTimeoutMs || timeoutMs > LIMITS.maxTimeoutMs) {
    throw new RangeError(`timeoutMs must be from ${LIMITS.minTimeoutMs} to ${LIMITS.maxTimeoutMs}`);
  }
}

/**
 * Run `jobs` ({ id, run(signal) => Promise }) with at most `concurrency`
 * running at once. Resolves (never rejects) with one result per job, in
 * input order: { id, outcome, value?, error?, durationMs } where outcome is
 * "fulfilled", "rejected", "timeout" or "cancelled".
 *
 * - A job that runs longer than `timeoutMs` is aborted (its signal fires
 *   with a TimeoutError) and settled as "timeout" at once, whether or not it
 *   honours the signal; its slot goes to the next job.
 * - Aborting `signal` cancels the run: running jobs are aborted with a
 *   CancelledError, and they and all queued jobs settle as "cancelled".
 * - `onEvent({ type: "start" | "settle", index, id, result? })` reports
 *   progress; an exception thrown by it is ignored.
 */
export function runPool(jobs, options = {}) {
  const {
    concurrency = 4,
    timeoutMs = 10_000,
    signal,
    timers = defaultTimers,
    now = defaultNow,
    onEvent = () => {},
  } = options;
  checkOptions({ concurrency, timeoutMs });
  const list = Array.from(jobs);

  return new Promise((resolve) => {
    const results = new Array(list.length);
    const active = new Map(); // index -> { controller, timer, startedAt }
    let next = 0;
    let settled = 0;
    let done = false;

    const emit = (event) => {
      try {
        onEvent(event);
      } catch {
        // A broken progress listener must not break the run.
      }
    };

    const complete = () => {
      if (done) return;
      done = true;
      signal?.removeEventListener("abort", cancelAll);
      resolve(results);
    };

    const settle = (index, result) => {
      if (results[index]) return;
      const slot = active.get(index);
      if (slot) {
        timers.clearTimeout(slot.timer);
        active.delete(index);
      }
      results[index] = Object.freeze({ id: list[index].id, ...result });
      settled += 1;
      emit({ type: "settle", index, id: list[index].id, result: results[index] });
      if (settled === list.length) complete();
      else launch();
    };

    const elapsed = (index) => {
      const slot = active.get(index);
      return slot ? Math.max(0, now() - slot.startedAt) : 0;
    };

    const start = (index) => {
      const job = list[index];
      const controller = new AbortController();
      const slot = { controller, timer: null, startedAt: now() };
      active.set(index, slot);
      slot.timer = timers.setTimeout(() => {
        if (results[index]) return;
        const durationMs = elapsed(index);
        const error = new TimeoutError(timeoutMs);
        controller.abort(error);
        settle(index, { outcome: "timeout", error, durationMs });
      }, timeoutMs);
      emit({ type: "start", index, id: job.id });

      let promise;
      try {
        promise = Promise.resolve(job.run(controller.signal));
      } catch (error) {
        promise = Promise.reject(error);
      }
      promise.then(
        (value) => settle(index, { outcome: "fulfilled", value, durationMs: elapsed(index) }),
        (error) => settle(index, { outcome: "rejected", error, durationMs: elapsed(index) }),
      );
    };

    function launch() {
      while (!done && active.size < concurrency && next < list.length) {
        const index = next;
        next += 1;
        start(index);
      }
    }

    function cancelAll() {
      if (done) return;
      const error = new CancelledError();
      next = list.length; // nothing queued may start from here on
      for (const index of [...active.keys()]) {
        const durationMs = elapsed(index);
        active.get(index).controller.abort(error);
        settle(index, { outcome: "cancelled", error, durationMs });
      }
      for (let index = 0; index < list.length; index += 1) {
        if (!results[index]) {
          results[index] = Object.freeze({ id: list[index].id, outcome: "cancelled", error, durationMs: 0 });
          settled += 1;
          emit({ type: "settle", index, id: list[index].id, result: results[index] });
        }
      }
      complete();
    }

    if (list.length === 0) {
      complete();
      return;
    }
    if (signal?.aborted) {
      cancelAll();
      return;
    }
    signal?.addEventListener("abort", cancelAll, { once: true });
    launch();
  });
}
