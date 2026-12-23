// The plate lab on the page: its controls, the clock, dragging, readings and the list of events.
import { solvedBy } from "./challenges.js?v=7074266cf0";
import { DEFAULT_SPEED, SINGLE_STEP, SPEEDS, advance, parseSpeed } from "./clock.js?v=7074266cf0";
import { $, h } from "./dom.js?v=7074266cf0";
import { drawLab } from "./draw-lab.js?v=7074266cf0";
import { fill, fixed } from "./format.js?v=7074266cf0";
import { addPart, dragging, surface, wake } from "./surface.js?v=7074266cf0";
import { AGE, CRUST, DT, MOTIONS, MOVE_MAX, SPEED, STARTS, START_IDS, clampSpeed, finished, floorWidth, ground, makeWorld, oldestFloor, situation, slabDepth, stepWorld, thickestCrust, travelled, viewRange } from "./tectonics.js?v=7074266cf0";

export const OUTS = Object.freeze(["moved", "width", "oldest", "crust", "height", "slab", "quakes", "deepest"]);
/** Highest point of the ground in the part of the world that is shown, km. */
export function highest(world) {
  const [from, to] = viewRange(world);
  let top = -Infinity;
  for (let x = from; x <= to; x += 5) top = Math.max(top, ground(world, x).top);
  return top;
}

export function makeLab(app) {
  const canvas = $("view");
  const { state } = app;
  const lab = { world: null, playing: false, pace: DEFAULT_SPEED };
  let rest = 0;
  let range = null;
  let grabbed = false;
  let textAge = 0;
  let logged = 0;
  const words = () => app.t();
  const num = (n, d = 0) => fixed(n, app.lang(), d);

  const drawOptions = () => ({ motion: state.motion, deep: state.deep, words: words().labWords, range });
  function draw({ glide = false } = {}) {
    const goal = viewRange(lab.world, state.deep);
    range = glide && range ? range.map((v, i) => v + (goal[i] - v) * 0.2) : goal;
    const { ctx, width, height } = surface(canvas);
    drawLab(ctx, width, height, lab.world, drawOptions());
  }

  function restart() {
    lab.world = makeWorld({ start: state.start, ageLeft: state.ageLeft, ageRight: state.ageRight, seed: 7 });
    rest = 0;
    logged = -1;
    draw();
    texts();
  }
  function run(steps) {
    if (!steps) return;
    stepWorld(lab.world, state.motion, state.speed, steps);
    for (const id of solvedBy(lab.world)) app.solve(id);
    if (finished(lab.world)) setPlaying(false);
  }
  function setPlaying(on) {
    const next = on && !finished(lab.world);
    if (next !== lab.playing) {
      lab.playing = next;
      rest = 0;
      playButton();
      if (!next) {
        draw();
        texts();
      }
    }
    wake();
  }
  function playButton() {
    $("play").classList.toggle("is-playing", lab.playing);
    $("play-label").textContent = lab.playing ? words().pause : words().play;
    document.documentElement.dataset.playing = String(lab.playing);
  }

  /** Everything written about the lab; called now and then, not for every frame. */
  function texts() {
    const t = words();
    const w = lab.world;
    const width = floorWidth(w);
    const [title, text] = t.situations[situation(w, state.motion)];
    const look = $("look");
    const end = w.moved >= MOVE_MAX - 1e-6 ? t.endFar : finished(w) ? t.endAge : null;
    if (look.dataset.key !== `${app.lang()}${title}${end}`) {
      look.dataset.key = `${app.lang()}${title}${end}`;
      look.replaceChildren(h("strong", { text: title }), ` ${end ?? text}`);
    }
    $("clock").textContent = fill(t.clock, { t: num(w.t, 1) });
    const top = highest(w);
    const oldest = oldestFloor(w);
    const values = {
      moved: fill(t.km, { n: num(w.moved) }),
      width: width > 0 ? fill(t.km, { n: num(width) }) : t.none,
      oldest: oldest > 0 ? fill(t.years, { n: num(oldest) }) : t.none,
      crust: fill(t.km, { n: num(thickestCrust(w)) }),
      height: fill(top >= 0 ? t.overSea : t.underSea, { n: num(Math.abs(top), 1) }),
      slab: w.slab ? fill(t.km, { n: num(slabDepth(w)) }) : t.none,
      quakes: num(w.quakeId),
      deepest: w.best.quake > 0 ? fill(t.km, { n: num(w.best.quake) }) : t.none,
    };
    for (const key of OUTS) $(`out-${key}`).textContent = values[key];
    $("sim").dataset.time = w.t.toFixed(2);
    if (w.log.length !== logged) {
      logged = w.log.length;
      $("log").replaceChildren(...(w.log.length ? w.log.toReversed().map((e) => h("li", { attrs: { "data-log": e.id } }, h("strong", { text: t.log[e.id][0] }), `, ${fill(t.logAt, { t: num(e.t, 1) })}. ${t.log[e.id][1]}`)) : [h("li", { text: t.logEmpty })]));
      $("view-summary").textContent = fill(t.summary, { t: num(w.t, 1), situation: `${title} ${text}`, km: num(w.moved), w: num(width), c: num(thickestCrust(w)) });
      const last = w.log[w.log.length - 1];
      if (last) app.say(`${t.log[last.id][0]}, ${fill(t.logAt, { t: num(last.t, 1) })}.`);
    }
  }
  function controls() {
    const t = words();
    for (const b of $("starts").children) b.setAttribute("aria-pressed", String(b.dataset.start === state.start));
    for (const b of $("motions").children) b.setAttribute("aria-pressed", String(b.dataset.motion === state.motion));
    $("speed").value = String(state.speed);
    $("speed-label").textContent = fill(t.speed, { n: num(state.speed) });
    $("speed-note").textContent = fill(t.speedNote, { n: num(state.speed), km: num(travelled(state.speed, 1)) });
    $("deep").checked = state.deep;
    for (const [side, id, key] of [["left", "age-left", "ageLeft"], ["right", "age-right", "ageRight"]]) {
      $(`${id}-row`).hidden = STARTS[state.start][side] !== "ocean";
      $(id).value = String(state[key]);
      $(`${id}-label`).textContent = fill(t[key], { n: num(state[key]) });
    }
  }

  function setMotion(motion) {
    if (motion === state.motion) return;
    state.motion = motion;
    controls();
    app.changed();
  }
  function setStart(start) {
    const playing = lab.playing;
    state.start = start;
    // Begin with a motion that does something interesting there.
    if (STARTS[start].gap || STARTS[start].left === "ocean") state.motion = "together";
    else state.motion = "apart";
    controls();
    restart();
    app.changed();
    setPlaying(playing);
  }

  // Dragging: the plate under the pointer follows it, and time goes on at the chosen speed.
  let side = -1;
  let carry = 0;
  let heading = { x: 0, y: 0 };
  dragging(canvas, {
    onStart: (p) => {
      const edge = -floorWidth(lab.world) / 2;
      side = p.x < ((edge - range[0]) / (range[1] - range[0])) * canvas.clientWidth ? -1 : 1;
      carry = 0;
      heading = { x: 0, y: 0 };
      grabbed = true;
      canvas.classList.add("is-grabbing");
    },
    onMove: (dx, dy) => {
      heading = { x: heading.x * 0.6 + dx, y: heading.y * 0.6 + dy };
      const sideways = Math.abs(heading.y) > 1.5 * Math.abs(heading.x);
      const motion = sideways ? "past" : heading.x * side > 0 ? "apart" : "together";
      const along = Math.abs(sideways ? dy : dx);
      if (motion !== state.motion && Math.hypot(heading.x, heading.y) < 8) return;
      setMotion(motion);
      carry += (along * (range[1] - range[0])) / canvas.clientWidth / travelled(state.speed, DT);
      const steps = Math.min(400, Math.floor(carry));
      carry -= Math.floor(carry);
      run(steps);
      draw({ glide: true });
      texts();
    },
    onEnd: () => {
      grabbed = false;
      canvas.classList.remove("is-grabbing");
      wake();
      draw();
      texts();
    },
  });
  canvas.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const motion = { ArrowLeft: "apart", ArrowRight: "together", ArrowUp: "past", ArrowDown: "past" }[event.key];
    if (motion) {
      event.preventDefault();
      setMotion(motion);
      single();
    } else if (event.key === " ") {
      event.preventDefault();
      if (!event.repeat) setPlaying(!lab.playing);
    }
  });
  function single() {
    setPlaying(false);
    run(SINGLE_STEP);
    draw();
    texts();
  }

  $("starts").replaceChildren(...START_IDS.map((id) => h("button", { type: "button", class: "btn", attrs: { "data-start": id, "aria-pressed": "false" } })));
  $("motions").replaceChildren(...MOTIONS.map((id) => h("button", { type: "button", class: "btn", attrs: { "data-motion": id, "aria-pressed": "false" } }, h("span", { class: "arrows", text: { apart: "← →", together: "→ ←", past: "↑ ↓" }[id], attrs: { "aria-hidden": "true" } }), h("span", { class: "word" }))));
  $("starts").addEventListener("click", (event) => {
    const id = event.target.closest("[data-start]")?.dataset.start;
    if (id) setStart(id);
  });
  $("motions").addEventListener("click", (event) => {
    const id = event.target.closest("[data-motion]")?.dataset.motion;
    if (!id) return;
    setMotion(id);
    draw();
    texts();
  });
  $("play").addEventListener("click", () => setPlaying(!lab.playing));
  $("step").addEventListener("click", single);
  $("reset").addEventListener("click", restart);
  $("tempo").replaceChildren(...SPEEDS.map((s) => h("option", { value: String(s) })));
  $("tempo").addEventListener("change", () => {
    lab.pace = parseSpeed($("tempo").value) ?? DEFAULT_SPEED;
    app.save("speed", String(lab.pace));
  });
  Object.assign($("speed"), { min: SPEED.min, max: SPEED.max, step: SPEED.step });
  $("speed").addEventListener("input", () => {
    state.speed = clampSpeed(Number($("speed").value));
    controls();
    app.changed();
  });
  $("deep").addEventListener("change", () => {
    state.deep = $("deep").checked;
    draw();
    app.changed();
  });
  for (const [id, key] of [["age-left", "ageLeft"], ["age-right", "ageRight"]]) {
    Object.assign($(id), { min: AGE.min, max: AGE.max, step: AGE.step });
    $(id).addEventListener("input", () => {
      state[key] = Number($(id).value);
      controls();
      restart();
      app.changed();
    });
  }

  addPart({
    canvas,
    active: () => lab.playing && !grabbed,
    frame: (ms) => {
      const next = advance(rest, ms, lab.pace);
      rest = next.rest;
      run(next.steps);
      draw({ glide: lab.playing });
      textAge += ms;
      if (textAge >= 150) {
        textAge = 0;
        texts();
      }
    },
    draw: () => lab.world && draw(),
  });

  return {
    lab, setPlaying, setStart, restart,
    /** Words in the chosen language. */
    translate() {
      const t = words();
      for (const b of $("starts").children) b.textContent = t.starts[b.dataset.start];
      for (const b of $("motions").children) b.querySelector(".word").textContent = t.motions[b.dataset.motion];
      for (const o of $("tempo").options) o.textContent = fill(t.tempoOption, { n: fixed(Number(o.value), app.lang(), o.value.includes(".") ? o.value.split(".")[1].length : 0) });
      $("tempo").value = String(lab.pace);
      $("crust-note").textContent = fill(t.crustNote, { o: num(CRUST.ocean), c: num(CRUST.continent) });
      controls();
      playButton();
      logged = -1;
      if (lab.world) {
        draw();
        texts();
      }
    },
    setPace(value) {
      lab.pace = value;
      $("tempo").value = String(value);
    },
  };
}
