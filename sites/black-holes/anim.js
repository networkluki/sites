// Animation loops. A loop runs one tick per animation frame while the tab is visible and stops
// by itself when the tab is hidden: nothing computes in the background.

const loops = new Set();

/**
 * tick(now) is called once per frame and returns false when the work is finished.
 * onStop(reason) is told why the loop ended: "done", "hidden" or "stopped".
 */
export function createLoop(tick, onStop = () => {}) {
  let frame = null;
  let active = false;
  const end = (reason) => {
    active = false;
    frame = null;
    loops.delete(loop);
    onStop(reason);
  };
  const run = (now) => {
    let more = false;
    try {
      more = tick(now) !== false;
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
      if (active || document.hidden) return;
      active = true;
      loops.add(loop);
      frame = window.requestAnimationFrame(run);
    },
    stop(reason = "stopped") {
      if (!active) return;
      window.cancelAnimationFrame(frame);
      end(reason);
    },
  };
  return loop;
}

/** Stops every running loop (used when the tab is hidden and when the page is redrawn). */
export function stopAllLoops(reason = "stopped") {
  for (const loop of [...loops]) loop.stop(reason);
}

export function installVisibilityPause() {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAllLoops("hidden");
  });
}
