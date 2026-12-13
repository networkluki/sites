// Autopilot dive console. The dive itself is ordinary scrolling (one window.scrollTo per
// animation frame), so the HUD, dive clock, sound and vessel react exactly as they do
// when the reader scrolls by hand. Any wheel, touch, key or manual scroll pauses it.
// With reduced motion there is no animation: two buttons jump from stop to stop.
import { MAX_DEPTH } from "./depth.js";
import {
  MULTIPLIERS,
  advanceDepth,
  clampMultiplier,
  metresPerSecond,
  nextStop,
  previousStop,
  secondsToBottom,
  splitSeconds,
} from "./autopilot.js";
import { el } from "./dom.js";

const MANUAL_TOLERANCE = 3; // px the page may differ from where the autopilot scrolled it
const PASSIVE_KEYS = new Set(["Tab", "Shift", "Control", "Alt", "Meta", "CapsLock"]);

// deps: rate() m/min, depth() the page's depth now, scrollTo(depth) -> px top it scrolled
// to, jump(depth), stops() [{ depth, label }], reducedMotion (MediaQueryList), storage.
export function createAutopilot(t, deps) {
  const $ = (id) => document.getElementById(id);
  const els = {
    controls: $("pilot"),
    toggle: $("pilot-toggle"),
    label: $("pilot-label"),
    speedField: $("pilot-speed-field"),
    speed: $("pilot-speed"),
    up: $("step-up"),
    down: $("step-down"),
    status: $("pilot-status"),
    eta: $("pilot-eta"),
    sky: $("sky-dive"),
  };
  let mode = "idle"; // idle | running | paused | bottom
  let reason = "user"; // why it paused: user | input
  let depth = 0;
  let last = 0;
  let frame = 0;
  let expectedTop = null;
  let stepText = "";
  let multiplier = clampMultiplier(deps.storage.get("autopilotSpeed"));

  const reduced = () => deps.reducedMotion.matches;

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function speedText() {
    const v = metresPerSecond(deps.rate(), multiplier);
    return t.ui().perSecond(t.fmt(v, v < 10 ? 1 : 0));
  }

  function statusText() {
    const ui = t.ui();
    if (reduced()) return stepText || ui.stepIntro;
    const rate = ui.perMinute(deps.rate());
    if (mode === "running") return ui.pilotRunning(rate, ui.pilotSpeed(multiplier), speedText());
    if (mode === "paused") return reason === "input" ? ui.pilotPausedInput : ui.pilotPausedUser;
    if (mode === "bottom") return ui.pilotBottom(t.metres(MAX_DEPTH));
    return ui.pilotIdle(rate);
  }

  // Not a live region: it changes every second while diving.
  function renderEta() {
    let text = "";
    if (!reduced() && (mode === "running" || mode === "paused")) {
      const parts = splitSeconds(secondsToBottom(depth, deps.rate(), multiplier));
      if (parts) text = t.ui().pilotEta(t.ui().durationSeconds(parts.hours, parts.minutes, parts.seconds));
    }
    setText(els.eta, text);
  }

  function render() {
    const ui = t.ui();
    const r = reduced();
    els.toggle.hidden = r;
    els.speedField.hidden = r;
    els.up.hidden = !r;
    els.down.hidden = !r;
    els.toggle.dataset.state = mode;
    setText(els.label, mode === "running" ? ui.pilotPause : mode === "paused" ? ui.pilotResume : mode === "bottom" ? ui.pilotAgain : ui.pilotStart);
    els.speed.replaceChildren(
      ...MULTIPLIERS.map((m) => el("option", { value: String(m), text: ui.pilotSpeed(m), selected: m === multiplier })),
    );
    setText(els.status, statusText());
    renderEta();
  }

  function tick(now) {
    frame = 0;
    if (mode !== "running") return;
    depth = advanceDepth(depth, deps.rate(), multiplier, last ? now - last : 0);
    last = now;
    expectedTop = deps.scrollTo(depth);
    renderEta();
    if (depth >= MAX_DEPTH) {
      mode = "bottom";
      expectedTop = null;
      render();
      return;
    }
    frame = window.requestAnimationFrame(tick);
  }

  function start() {
    if (reduced() || mode === "running") return;
    depth = deps.depth();
    if (mode !== "paused" && depth >= MAX_DEPTH - 0.5) depth = 0; // dive again from the surface
    mode = "running";
    last = 0;
    expectedTop = deps.scrollTo(depth);
    render();
    frame = window.requestAnimationFrame(tick);
  }

  function pause(why = "user") {
    if (mode !== "running") return;
    mode = "paused";
    reason = why;
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    expectedTop = null;
    render();
  }

  // Called from the page's scroll listener: a scroll the autopilot did not make is manual.
  function noticeScroll() {
    if (mode === "running" && expectedTop !== null && Math.abs(window.scrollY - expectedTop) > MANUAL_TOLERANCE) pause("input");
  }

  // After a re-render or resize moved the page: take the next frame's position as given.
  function resync() {
    expectedTop = null;
  }

  function step(direction) {
    const stops = deps.stops();
    const here = deps.depth();
    const target = direction > 0 ? nextStop(here, stops.map((s) => s.depth)) : previousStop(here, stops.map((s) => s.depth));
    deps.jump(target);
    const stop = stops.find((s) => s.depth === target);
    stepText = t.ui().stepAt(stop ? stop.label : t.metres(target));
    setText(els.status, stepText);
  }

  const ownControl = (target) => target instanceof Node && (els.controls.contains(target) || els.sky.contains(target));

  els.toggle.addEventListener("click", () => (mode === "running" ? pause("user") : start()));
  els.speed.addEventListener("change", () => {
    multiplier = clampMultiplier(els.speed.value);
    deps.storage.set("autopilotSpeed", String(multiplier));
    setText(els.status, statusText());
    renderEta();
  });
  els.up.addEventListener("click", () => step(-1));
  els.down.addEventListener("click", () => step(1));
  els.sky.addEventListener("click", () => {
    if (reduced()) {
      deps.jump(0);
      stepText = t.ui().stepAt(t.ui().surface);
      render();
    } else if (mode !== "running") {
      start();
    }
  });

  window.addEventListener("wheel", (event) => !ownControl(event.target) && pause("input"), { passive: true });
  window.addEventListener("touchstart", (event) => !ownControl(event.target) && pause("input"), { passive: true });
  document.addEventListener("keydown", (event) => {
    if (mode !== "running" || PASSIVE_KEYS.has(event.key)) return;
    if (event.target === els.speed) return; // arrow keys change the speed
    if (event.target === els.toggle && (event.key === "Enter" || event.key === " ")) return; // the button's own keys
    pause("input");
  });
  deps.reducedMotion.addEventListener("change", () => {
    pause("user");
    stepText = "";
    render();
  });

  return {
    render,
    pause,
    noticeScroll,
    resync,
    get mode() {
      return mode;
    },
  };
}
