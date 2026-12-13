// Main-thread side of rendering: a prioritised queue in front of one worker,
// a byte-budgeted cache, and a main-thread fallback when workers fail.
import { LruCache } from "./cache.js";

const WORKER_TIMEOUT_MS = 15000;

export class SlideRenderer {
  constructor({ workerUrl, maxBytes = 64 * 1024 * 1024, onFallback = () => {} } = {}) {
    this.workerUrl = workerUrl;
    this.cache = new LruCache(maxBytes);
    this.jobs = new Map(); // key -> job
    this.busy = null;
    this.worker = null;
    this.mode = "worker";
    this.nextId = 1;
    this.onFallback = onFallback;
    this.local = null;
  }

  static key(kind, seed, width, height) {
    return `${kind}:${seed}:${width}x${height}`;
  }

  /** Resolve with { pixels: Uint8ClampedArray, width, height, ms, via }. */
  request(kind, seed, width, height, priority = 0) {
    const key = SlideRenderer.key(kind, seed, width, height);
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve({ ...cached, cached: true });
    let job = this.jobs.get(key);
    if (job) {
      job.priority = Math.min(job.priority, priority);
      return job.promise;
    }
    job = { key, kind, seed, width, height, priority, order: this.nextId++ };
    job.promise = new Promise((resolve, reject) => {
      job.resolve = resolve;
      job.reject = reject;
    });
    this.jobs.set(key, job);
    this.pump();
    return job.promise;
  }

  /** Forget queued jobs that are no longer wanted (for example after a shuffle). */
  drop(predicate) {
    for (const [key, job] of this.jobs) {
      if (job !== this.busy && predicate(job)) {
        this.jobs.delete(key);
        job.reject(new DOMException("dropped", "AbortError"));
      }
    }
  }

  pump() {
    if (this.busy || this.jobs.size === 0) return;
    let best = null;
    for (const job of this.jobs.values()) {
      if (!best || job.priority < best.priority || (job.priority === best.priority && job.order < best.order)) best = job;
    }
    this.busy = best;
    const run = this.mode === "worker" ? this.runInWorker(best) : this.runLocally(best);
    run.then(
      (result) => this.finish(best, result, null),
      (error) => this.finish(best, null, error),
    );
  }

  finish(job, result, error) {
    this.jobs.delete(job.key);
    this.busy = null;
    if (result) {
      this.cache.set(job.key, result, result.pixels.byteLength);
      job.resolve(result);
    } else {
      job.reject(error);
    }
    this.pump();
  }

  ensureWorker() {
    if (this.worker) return this.worker;
    this.worker = new Worker(this.workerUrl, { type: "module" });
    return this.worker;
  }

  runInWorker(job) {
    return new Promise((resolve, reject) => {
      let worker;
      try {
        worker = this.ensureWorker();
      } catch {
        this.fallBack("workers are not available");
        this.runLocally(job).then(resolve, reject);
        return;
      }
      const id = this.nextId++;
      const cleanup = () => {
        clearTimeout(timer);
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
      };
      const onMessage = (event) => {
        const msg = event.data;
        if (!msg || msg.id !== id) return;
        cleanup();
        const valid =
          msg.ok === true &&
          msg.width === job.width &&
          msg.height === job.height &&
          msg.buffer instanceof ArrayBuffer &&
          msg.buffer.byteLength === job.width * job.height * 4;
        if (!valid) {
          reject(new Error(msg.error || "invalid worker reply"));
          return;
        }
        resolve({ pixels: new Uint8ClampedArray(msg.buffer), width: msg.width, height: msg.height, ms: msg.ms, via: "worker" });
      };
      const onError = (event) => {
        event.preventDefault?.();
        cleanup();
        this.fallBack("the worker failed to start");
        this.runLocally(job).then(resolve, reject);
      };
      const timer = setTimeout(() => {
        cleanup();
        this.fallBack("the worker did not answer in time");
        this.runLocally(job).then(resolve, reject);
      }, WORKER_TIMEOUT_MS);
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError);
      worker.postMessage({ id, kind: job.kind, seed: job.seed, width: job.width, height: job.height });
    });
  }

  fallBack(reason) {
    if (this.mode === "main") return;
    this.mode = "main";
    try {
      this.worker?.terminate();
    } catch {
      // ignore
    }
    this.worker = null;
    this.onFallback(reason);
  }

  async runLocally(job) {
    if (!this.local) this.local = import("./render.js");
    const { renderScene } = await this.local;
    // Yield first so the page can paint the loading state.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const started = performance.now();
    const pixels = renderScene(job.kind, job.seed, job.width, job.height);
    return { pixels, width: job.width, height: job.height, ms: performance.now() - started, via: "main thread" };
  }
}
