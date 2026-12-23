// The island chain, and the land that rises after the ice.
import { $, h } from "./dom.js?v=7074266cf0";
import { drawHotspot, drawShore } from "./draw-small.js?v=7074266cf0";
import { fill, fixed } from "./format.js?v=7074266cf0";
import { compass, plateVelocity } from "./geo.js?v=7074266cf0";
import { HAWAII, PLATE_SPEED, UPLIFT_MM, YEARS, bestSpeed, clampPlateSpeed, clampYears, goodGuess, rise, speedFrom } from "./hotspot.js?v=7074266cf0";
import { SWEDEN } from "./continents.js?v=7074266cf0";
import { POLES } from "./plates-data.js?v=7074266cf0";
import { addPart, surface, wake } from "./surface.js?v=7074266cf0";

const END = 28; // million years in the picture
export function makeHotspot(app) {
  const canvas = $("chain");
  const { state } = app;
  let time = END;
  let years = YEARS.def;
  const num = (n, d = 0) => fixed(n, app.lang(), d);
  const riseNow = () => num(rise(years), rise(years) < 10 ? 1 : 0);

  function draw() {
    const { ctx, width, height } = surface(canvas);
    drawHotspot(ctx, width, height, { speed: state.hot, time, words: app.t().hotWords });
  }
  function shore() {
    const { ctx, width, height } = surface($("shore"));
    drawShore(ctx, width, height, { rise: rise(years), words: app.t(), number: riseNow() });
  }
  function texts() {
    const t = app.t();
    $("hot").value = String(state.hot);
    $("hot-label").textContent = fill(t.hotSpeed, { n: num(state.hot, 1) });
    $("hot-text").textContent = goodGuess(state.hot) ? fill(t.hotGood, { n: num(state.hot, 1), best: num(bestSpeed(), 1) }) : state.hot < bestSpeed() ? t.hotSlow : t.hotFast;
    $("years").value = String(years);
    $("years-label").textContent = fill(t.waitYears, { n: num(years) });
    $("rise-text").textContent = fill(t.riseText, { n: num(years), coast: riseNow(), north: num(rise(years, UPLIFT_MM.north), 1) });
    $("shore").setAttribute("aria-label", fill(t.riseLabel, { n: num(years) }));
  }
  Object.assign($("hot"), { min: PLATE_SPEED.min, max: PLATE_SPEED.max, step: PLATE_SPEED.step });
  const setSpeed = (value, own) => {
    state.hot = clampPlateSpeed(value);
    if (own && goodGuess(state.hot)) app.solve("hawaii");
    texts();
    draw();
    app.changed();
  };
  $("hot").addEventListener("input", () => setSpeed(Number($("hot").value), true));
  $("hot-fit").addEventListener("click", () => setSpeed(bestSpeed(), false));
  $("hot-run").addEventListener("click", () => {
    time = 0;
    wake();
  });
  Object.assign($("years"), { min: YEARS.min, max: YEARS.max, step: 1 });
  $("years").addEventListener("input", () => {
    years = clampYears(Number($("years").value));
    texts();
    shore();
  });
  addPart({
    canvas,
    active: () => time < END,
    frame: (ms) => {
      time = Math.min(END, time + (Math.min(100, ms) / 1000) * 4);
      draw();
    },
    draw,
  });
  addPart({ canvas: $("shore"), draw: shore });
  return {
    translate() {
      const t = app.t();
      $("hot-rows").replaceChildren(...HAWAII.map((p) => h("tr", {}, h("td", { text: p.name }), h("td", { text: num(p.age, 2) }), h("td", { text: num(p.km) }), h("td", { text: num(speedFrom(p), 1) }))));
      const v = plateVelocity(POLES.EU, SWEDEN);
      $("sweden-text").textContent = fill(t.swedenText, { speed: num(v.speed), dir: t.dirs[compass(v.bearing)] });
      texts();
      draw();
      shore();
    },
    refresh() {
      texts();
      draw();
    },
  };
}
