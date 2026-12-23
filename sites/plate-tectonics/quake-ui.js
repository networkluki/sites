// Finding the epicentre from three stations, and the magnitude calculator.
import { NEAR_ENOUGH } from "./challenges.js?v=7074266cf0";
import { $, h } from "./dom.js?v=7074266cf0";
import { drawQuakeMap, drawTraces, quakeView } from "./draw-small.js?v=7074266cf0";
import { big, fill, fixed } from "./format.js?v=7074266cf0";
import { addPart, dragging, surface, wake } from "./surface.js?v=7074266cf0";
import { AREA, GAP_MAX, MAG, SEED_MAX, STATIONS, TRACE_SECONDS, clampMagnitude, dist, distanceFromGap, energyRatio, locate, makeQuake, swingRatio } from "./waves.js?v=7074266cf0";

const WAVE_SECONDS = 20; // seconds of waves per second of playback
const START_GAP = 6;

export function makeQuakes(app) {
  const [map, traces] = [$("quake-map"), $("traces")];
  const { state } = app;
  let quake = makeQuake(state.seed);
  let gaps = STATIONS.map(() => START_GAP);
  let guess = null;
  let computed = null;
  let shown = false;
  let wave = null;
  const num = (n, d = 0) => fixed(n, app.lang(), d);

  function draw() {
    const t = app.t();
    const a = surface(map);
    drawQuakeMap(a.ctx, a.width, a.height, { gaps, guess, computed, quake, shown, wave, words: t });
    const b = surface(traces);
    drawTraces(b.ctx, b.width, b.height, { gaps, quake, wave, words: t });
  }
  function texts() {
    const t = app.t();
    STATIONS.forEach((s, i) => {
      $(`gap-${s.id}`).value = String(gaps[i]);
      $(`gap-${s.id}-label`).textContent = fill(t.gap, { id: s.id, s: num(gaps[i], 1), km: num(distanceFromGap(gaps[i])) });
    });
    const parts = [];
    if (wave !== null) parts.push(fill(t.waveTime, { t: num(wave) }));
    else if (guess) {
      const km = dist(guess, quake);
      parts.push(fill(km <= NEAR_ENOUGH ? t.guessNear : t.guessFar, { km: num(km) }));
    } else if (!computed && !shown) parts.push(t.wavesStart);
    if (wave === null && computed) parts.push(fill(t.computedText, { km: num(computed.miss) }));
    if (wave === null && shown) parts.push(t.revealText);
    $("quake-text").textContent = parts.join(" ");
  }
  function update() {
    texts();
    draw();
  }
  function place(point) {
    guess = { x: Math.min(AREA.width, Math.max(0, point.x)), y: Math.min(AREA.height, Math.max(0, point.y)) };
    if (!shown && dist(guess, quake) <= NEAR_ENOUGH) app.solve("epicentre");
    update();
  }
  function fresh(seed) {
    state.seed = seed;
    quake = makeQuake(seed);
    [gaps, guess, computed, shown, wave] = [STATIONS.map(() => START_GAP), null, null, false, null];
    update();
  }
  $("gaps").replaceChildren(...STATIONS.map((s) => h("div", { class: "slider" }, h("label", { id: `gap-${s.id}-label`, htmlFor: `gap-${s.id}` }), h("input", { type: "range", id: `gap-${s.id}`, min: "0", max: String(GAP_MAX), step: "0.5" }))));
  STATIONS.forEach((s, i) => {
    $(`gap-${s.id}`).addEventListener("input", () => {
      gaps[i] = Number($(`gap-${s.id}`).value);
      computed = null;
      update();
    });
  });
  dragging(map, {
    onMove: (dx, dy) => {
      if (!guess) return;
      const { scale } = quakeView(map.clientWidth, map.clientHeight);
      place({ x: guess.x + dx / scale, y: guess.y + dy / scale });
    },
    onTap: (x, y) => place(quakeView(map.clientWidth, map.clientHeight).km(x, y)),
  });
  map.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const move = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key];
    if (!move) return;
    event.preventDefault();
    const from = guess ?? { x: AREA.width / 2, y: AREA.height / 2 };
    place({ x: from.x + move[0], y: from.y + move[1] });
  });
  $("send").addEventListener("click", () => {
    wave = 0;
    update();
    wake();
  });
  $("solve").addEventListener("click", () => {
    computed = locate(STATIONS, gaps.map(distanceFromGap));
    // Three circles that do not meet can give a point far away: it is shown at the edge of the map.
    if (computed) computed = { ...computed, x: Math.min(AREA.width, Math.max(0, computed.x)), y: Math.min(AREA.height, Math.max(0, computed.y)) };
    update();
  });
  $("reveal").addEventListener("click", () => {
    shown = true;
    update();
  });
  $("new-quake").addEventListener("click", () => {
    fresh((state.seed % SEED_MAX) + 1);
    app.changed();
  });
  let textAge = 0;
  addPart({
    canvas: map,
    active: () => wave !== null,
    frame: (ms) => {
      wave += (Math.min(100, ms) / 1000) * WAVE_SECONDS;
      textAge += ms;
      if (wave >= TRACE_SECONDS) {
        wave = null;
        update();
        return;
      }
      if (textAge > 250) {
        textAge = 0;
        texts();
      }
      draw();
    },
    draw,
  });
  addPart({ canvas: traces, draw });

  // The magnitude calculator.
  const mags = { a: 5, b: 7 };
  function magnitudes() {
    const t = app.t();
    for (const key of ["a", "b"]) {
      $(`mag-${key}`).value = String(mags[key]);
      $(`mag-${key}-label`).textContent = fill(key === "a" ? t.magA : t.magB, { m: num(mags[key], 1) });
    }
    const [low, high] = [Math.min(mags.a, mags.b), Math.max(mags.a, mags.b)];
    $("mag-text").textContent = low === high ? t.magSame : fill(t.magText, { swing: big(swingRatio(low, high), app.lang()), energy: big(energyRatio(low, high), app.lang()) });
  }
  for (const key of ["a", "b"]) {
    Object.assign($(`mag-${key}`), { min: MAG.min, max: MAG.max, step: MAG.step });
    $(`mag-${key}`).addEventListener("input", () => {
      mags[key] = clampMagnitude(Number($(`mag-${key}`).value));
      magnitudes();
    });
  }
  return {
    translate() {
      magnitudes();
      update();
    },
    refresh: () => fresh(state.seed),
  };
}
