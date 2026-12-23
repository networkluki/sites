// Playing, pausing and stepping, shared by the journeys and the heart lab. The loop runs only while
// something is playing, its view is on the screen and the tab is visible.
import { SPEEDS, advance, parseSpeed } from "./clock.js?v=6dd9f9a108";
import { h, setText } from "./dom.js?v=6dd9f9a108";

export function makePlayer({ button, select, stage, run, isShown, onSpeed }) {
  let playing = false;
  let onScreen = true;
  let speed = 1;
  let rest = 0;
  let last = null;
  let frame = 0;
  let words = { play: "", pause: "" };
  const running = () => playing && onScreen && isShown() && !document.hidden;

  function tick(now) {
    frame = 0;
    if (!running()) { last = null; return; }
    if (last !== null) {
      const { steps, rest: left } = advance(rest, now - last, speed);
      rest = left;
      if (steps) run(steps);
    }
    last = now;
    if (running()) frame = requestAnimationFrame(tick);
  }
  function sync() {
    if (running() && !frame) { last = null; frame = requestAnimationFrame(tick); }
    if (!running() && frame) { cancelAnimationFrame(frame); frame = 0; last = null; }
  }
  function show() {
    button.classList.toggle("is-playing", playing);
    setText(button.querySelector(".play-label"), playing ? words.pause : words.play);
  }
  const api = {
    get playing() { return playing; },
    get speed() { return speed; },
    set(value) { playing = value; rest = 0; show(); sync(); },
    sync,
    setSpeed(value) { speed = SPEEDS.includes(value) ? value : 1; select.value = String(speed); },
    words(t, format) {
      words = { play: t.play, pause: t.pause };
      select.replaceChildren(...SPEEDS.map((v) => h("option", { value: String(v), text: `${format(v)}×` })));
      select.value = String(speed);
      show();
    },
  };
  select.addEventListener("change", () => { const v = parseSpeed(select.value); if (v !== null) { speed = v; onSpeed(v); } });
  new IntersectionObserver((entries) => { onScreen = entries.at(-1).isIntersecting; sync(); }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  return api;
}
