// The one animation loop on the page (the expanding grid). It runs one tick per animation frame,
// only after the visitor starts it, and stops by itself when the tab is hidden, when its figure
// leaves the screen and when the system asks for reduced motion. Nothing computes in the background.

const loops = new Set();

/**
 * tick(dtMs) is called once per frame with the time since the previous frame (capped at 100 ms)
 * and returns false when the work is finished. onStop(reason) is told why the loop ended:
 * "done", "hidden", "offscreen", "reduced" or "stopped".
 */
export function createLoop(tick, onStop = () => {}) {
  let frame = null;
  let active = false;
  let last = null;
  const end = (reason) => {
    active = false;
    frame = null;
    last = null;
    loops.delete(loop);
    onStop(reason);
  };
  const run = (now) => {
    const dt = last === null ? 16 : Math.min(100, Math.max(0, now - last));
    last = now;
    let more = false;
    try {
      more = tick(dt) !== false;
    } catch (error) {
      end("stopped");
      throw error;
    }
    if (!active) return; // stopped from inside the tick
    if (!more) end("done");
    else if (document.hidden) end("hidden");
    else frame = window.requestAnimationFrame(run);
  };
  const loop = {
    get running() {
      return active;
    },
    start() {
      if (active || document.hidden || prefersReducedMotion()) return false;
      active = true;
      loops.add(loop);
      frame = window.requestAnimationFrame(run);
      return true;
    },
    stop(reason = "stopped") {
      if (!active) return;
      window.cancelAnimationFrame(frame);
      end(reason);
    },
  };
  return loop;
}

export function prefersReducedMotion() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function stopAllLoops(reason = "stopped") {
  for (const loop of [...loops]) loop.stop(reason);
}

/** Stops every loop when the tab is hidden or when reduced motion is switched on. Call once. */
export function installPauses(onReducedChange = () => {}) {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAllLoops("hidden");
  });
  if (typeof window.matchMedia === "function") {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    query.addEventListener("change", () => {
      if (query.matches) stopAllLoops("reduced");
      onReducedChange(query.matches);
    });
  }
}

/** Stops `loop` when `element` is no longer on screen. */
export function stopWhenOffscreen(loop, element) {
  if (typeof IntersectionObserver !== "function") return;
  new IntersectionObserver((entries) => {
    if (entries.some((entry) => !entry.isIntersecting)) loop.stop("offscreen");
  }).observe(element);
}
