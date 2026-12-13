// Lights-off mode. Below 1,000 m (no sunlight, NOAA) the scene goes dark except for
// bioluminescence and a soft torch cone that follows the pointer, or sits in the middle
// of the screen for touch and keyboard (and moves to a creature that gets keyboard focus).
//
// Built from cheap pieces with no layout reads per frame:
//  - .veil, a fixed layer under the creatures, darkens water, landmarks and seabed
//    outside the torch; it is clipped so it starts at the 1,000 m line;
//  - .life gets a CSS mask: everything above 1,000 m plus the torch circle;
//  - .glow-life holds twins of the glowing creatures with only their glowing parts.
//    It is not masked, so the glow stays visible everywhere. Twins run the same CSS
//    animations; when they appear they are synchronised with the Web Animations API.
import { depthToY } from "./depth.js";

export const DARK_FROM = 1000; // m

// deps: storage, twins() -> iterable of [row, twin], oceanTop() -> px
export function createLights(t, deps) {
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const button = $("lights-toggle");
  const note = $("lights-note");
  const life = $("life");
  const veil = $("veil");
  const darkTop = depthToY(DARK_FROM);
  let on = deps.storage.get("lights") === "1";
  let deep = false;
  let pointer = null; // viewport { x, y } of a mouse or pen; null = centre of the screen
  let frame = 0;
  const written = new Map();

  life.style.setProperty("--dark-top", `${darkTop}px`);

  function write(node, prop, value) {
    const key = `${node.id}${prop}`;
    if (written.get(key) === value) return;
    written.set(key, value);
    node.style.setProperty(prop, value);
  }

  // A twin that has just appeared starts its animation a frame or more late: wait until
  // it is ready, then copy the creature's current time.
  function syncTwin(row, twin) {
    const a = row.firstElementChild?.getAnimations?.()[0];
    const b = twin.firstElementChild?.getAnimations?.()[0];
    if (!a || !b) return;
    b.ready
      .then(() => {
        if (a.currentTime !== null) b.currentTime = a.currentTime;
      })
      .catch(() => {}); // cancelled: the twin was hidden again
  }

  function syncAll() {
    for (const [row, twin] of deps.twins()) syncTwin(row, twin);
  }

  function renderNote() {
    const text = !on ? "" : deep ? t.ui().lightsNoteDeep : t.ui().lightsNoteShallow;
    if (note.textContent !== text) note.textContent = text;
    note.hidden = !text;
  }

  function render() {
    button.setAttribute("aria-pressed", String(on));
    renderNote();
  }

  // Runs in the scroll frame: reads only cached values and window metrics, writes styles.
  function update() {
    if (!on) return;
    const lineY = deps.oceanTop() + darkTop - window.scrollY; // where 1,000 m is on screen
    const isDeep = lineY < window.innerHeight;
    if (isDeep !== deep) {
      deep = isDeep;
      body.classList.toggle("lights-deep", deep);
      if (deep) syncAll();
      renderNote();
    }
    if (!deep) return;
    const x = pointer ? pointer.x : window.innerWidth / 2;
    const y = pointer ? pointer.y : window.innerHeight / 2;
    write(veil, "--veil-top", `${Math.max(0, Math.round(lineY))}px`);
    write(veil, "--torch-x", `${Math.round(x)}px`);
    write(veil, "--torch-y", `${Math.round(y)}px`);
    write(life, "--torch-x", `${Math.round(x)}px`);
    write(life, "--torch-ly", `${Math.round(window.scrollY + y - deps.oceanTop())}px`);
  }

  function schedule() {
    if (!frame) {
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    }
  }

  function set(value) {
    on = value;
    deps.storage.set("lights", on ? "1" : "0");
    body.classList.toggle("lights-off", on);
    if (!on) {
      deep = false;
      body.classList.remove("lights-deep");
    }
    render();
    update();
  }

  button.addEventListener("click", (event) => {
    if (event.detail === 0) pointer = null; // keyboard: torch in the middle
    set(!on);
  });
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!on || (event.pointerType !== "mouse" && event.pointerType !== "pen")) return;
      pointer = { x: event.clientX, y: event.clientY };
      schedule();
    },
    { passive: true },
  );
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (on && event.pointerType === "touch" && pointer) {
        pointer = null; // touch: torch in the middle
        schedule();
      }
    },
    { passive: true },
  );
  // A creature that gets keyboard focus stops swimming; aim the torch at it and hold its
  // twin still too, then resynchronise the pair when focus moves on.
  life.addEventListener("focusin", (event) => {
    const swimmer = event.target.closest?.(".swimmer");
    if (!swimmer) return;
    const twin = deps.twinOf(swimmer.parentElement);
    const visible = swimmer.matches(":focus-visible");
    if (twin && visible) twin.classList.add("held");
    if (on && visible) {
      const r = swimmer.getBoundingClientRect();
      pointer = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      schedule();
    }
  });
  life.addEventListener("focusout", (event) => {
    const swimmer = event.target.closest?.(".swimmer");
    const twin = swimmer && deps.twinOf(swimmer.parentElement);
    if (!twin || !twin.classList.contains("held")) return;
    twin.classList.remove("held");
    window.requestAnimationFrame(() => syncTwin(swimmer.parentElement, twin));
  });

  body.classList.toggle("lights-off", on);
  return {
    render,
    update,
    get on() {
      return on;
    },
  };
}
