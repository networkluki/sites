// The large map, the small one beside it and the controls.
import { $, h } from "./dom.js?v=82c229e525";
import { BY, deg, MAPS, rad } from "./geo.js?v=82c229e525";
import { makeMap } from "./map.js?v=82c229e525";
import { CITIES, ERRORS, GOALS, look, NAMED, spot, start, TRIES } from "./model.js?v=82c229e525";
import { makePainter } from "./paint.js?v=82c229e525";
import { calm, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=82c229e525";
import { SOURCES } from "./sources.js?v=82c229e525";
import { EN } from "./text-en.js?v=82c229e525";
import { SV } from "./text-sv.js?v=82c229e525";

const G = { s: start(), v: null, from: null, t: 1, drag: null, done: new Set() };
const shell = makeShell({ slug: "map-projections", SV, EN, SOURCES, build });
const { S } = shell;
let [large, small, hud, names] = [null, null, null, null];
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const percent = (x) => x.toLocaleString(S.t.locale, { style: "percent", maximumFractionDigits: 0 });
const title = (code) => names.of(code);
const city = (id) => S.t.cities[id];
/** Two digits are enough: the outlines are rough. */
const area = (km2) => {
  if (km2 >= 1e6) return fill(S.t.million, { n: num(km2 / 1e6, km2 >= 1e7 ? 0 : 1) });
  const step = 10 ** Math.max(0, Math.floor(Math.log10(km2)) - 1);
  return `${num(Math.round(km2 / step) * step)} km²`;
};
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const tidy = ([l, f]) => [Math.round(wrap(l) * 10) / 10 || 0, Math.round(Math.min(90, Math.max(-90, f)) * 10) / 10 || 0];
const now = () => spot(G.s, G.s.chosen).map(deg);
for (const id of (shell.load("goals") ?? "").split(",")) if (GOALS.some((g) => g.id === id)) G.done.add(id);
if (Object.hasOwn(MAPS, shell.load("map") ?? "")) G.s.map = shell.load("map");

function think() {
  G.v = look(G.s);
  for (const g of GOALS) if (!G.done.has(g.id) && g.test(G.s, G.v)) {
    G.done.add(g.id);
    shell.save("goals", [...G.done].join(","));
    shell.announce(fill(S.t.goalDone, { name: S.t.goals[g.id][0] }));
  }
}
function draw() {
  if (large?.p.w) large.draw(G.s, { from: G.from, t: G.t, title, city });
  // The small globe always shows the side where the chosen country is.
  if (small?.p.w) small.draw(G.s, { name: G.s.other, centre: G.s.other === "globe" ? tidy(now()) : G.s.centre, title: () => "", city: () => "" });
}
const clock = makeClock({
  step: (dt) => {
    G.t = Math.min(1, G.t + dt / 1.1);
  }, draw, slow, done: () => G.t >= 1,
});
function change(map) {
  if (map === G.s.map) return;
  G.from = G.s.map;
  G.s.map = map;
  shell.save("map", map);
  G.t = calm.matches ? 1 : 0;
  clock.set(G.t < 1);
}
function told() {
  const { say } = S.t;
  const { s, v } = G;
  const name = title(s.chosen);
  if (v.hidden) return [fill(say.hidden, { name }), "warn"];
  if (v.times > 1.03) return [fill(say.large, { name, n: num(v.times, 1), a: area(v.looks) }), v.times > 1.5 ? "bad" : "warn"];
  if (v.times < 0.97) return [fill(say.small, { name, p: percent(v.times) }), "warn"];
  return [fill(say.right, { name }), "good"];
}
function slow() {
  const { t } = S;
  const { s, v } = G;
  hud.update({
    real: [area(v.real), t.hud.realNote],
    looks: [v.hidden ? "–" : `${num(v.times, v.times < 10 ? 2 : 1)} ×`, v.hidden ? "" : fill(t.hud.looksNote, { a: area(v.looks) }), v.hidden ? "" : Math.abs(v.times - 1) < 0.03 ? "good" : v.times > 1.5 ? "bad" : "warn"],
    shape: [v.hidden ? "–" : `${num(deg(v.angle))}°`, t.hud.shapeNote],
    place: [place(now()[1], t.north, t.south), place(now()[0], t.east, t.west)],
  });
  const [text, tone] = told();
  put($("say"), text);
  $("say").className = `say ${tone}`;
  put($("about"), t.maps[s.map][1]);
  put($("way"), !v.route ? "" : fill(v.route.straight === null ? t.wayHidden : v.route.straight - v.route.real < 30 ? t.waySame : t.wayLonger, { a: num(Math.round(v.route.real / 10) * 10), b: num(Math.round((v.route.straight ?? 0) / 10) * 10), c: num(Math.round(((v.route.straight ?? 0) - v.route.real) / 10) * 10) }));
  $("way").hidden = !v.route;
  $("canvas").setAttribute("aria-label", `${fill(t.scene, { map: t.maps[s.map][0] })} ${text}`);
  $("small").setAttribute("aria-label", fill(t.sceneSmall, { map: t.maps[s.other][0], name: title(s.chosen) }));
  for (const el of $("maps").children) el.setAttribute("aria-pressed", String(el.dataset.k === `map-${s.map}`));
  for (const k of Object.keys(MAPS)) $(`row-${k}`).classList.toggle("now", k === s.map);
  $("home").disabled = !Object.keys(s.moved).length;
  for (const g of GOALS) {
    $(`goal-${g.id}`).className = G.done.has(g.id) ? "done" : "";
    put($(`mark-${g.id}`), G.done.has(g.id) ? "✓" : "○");
    $(`mark-${g.id}`).setAttribute("aria-label", G.done.has(g.id) ? t.reached : t.notReached);
  }
  ui.sync();
}
const place = (d, plus, minus) => `${num(Math.abs(d))}° ${Math.round(d) < 0 ? minus : plus}`;
const refresh = () => {
  think();
  draw();
  slow();
};
const ui = makeUi(refresh);
function move(to) {
  G.s.moved = { ...G.s.moved, [G.s.chosen]: tidy(to) };
}

// ---- Building the page ----------------------------------------------------------------------------

function build(t) {
  ui.clear();
  names = new Intl.DisplayNames([t.locale], { type: "region" });
  hud = makeHud(t.hud.title, ["real", "looks", "shape", "place"].map((k) => [k, t.hud[k]]));
  const list = Object.fromEntries(NAMED.map((c) => [c, title(c)]).sort((a, b) => a[1].localeCompare(b[1], t.locale)));
  const cities = Object.fromEntries(Object.keys(CITIES).map((c) => [c, city(c)]));
  const maps = Object.fromEntries(Object.keys(MAPS).map((m) => [m, t.maps[m][0]]));
  const check = (key) => ui.check(key, t.checks[key], () => G.s[key], (v) => {
    G.s[key] = v;
  });
  const slider = (key, max, value, set) => ui.slider(key, t[key], { min: -max, max, step: 1, value: () => Math.round(value()), text: (v) => (key.endsWith("lat") ? place(v, t.north, t.south) : place(v, t.east, t.west)), set });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.mapsTitle), h("div", { class: "seg", id: "maps" }, Object.keys(MAPS).map((m) => h("button", { type: "button", "data-k": `map-${m}`, onclick: () => {
      change(m);
      refresh();
    } }, maps[m]))), h("p", { id: "about" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" }, h("canvas", { id: "canvas", role: "img" }), h("p", { class: "say", id: "say" }),
        h("div", { class: "seg", id: "tries", role: "group", "aria-label": t.triesTitle }, Object.entries(TRIES).map(([k, [code, lon, lat]]) => h("button", { type: "button", "data-k": `try-${k}`, onclick: () => {
          G.s.chosen = code;
          move([lon, lat]);
          refresh();
        } }, t.tries[k])), h("button", { type: "button", id: "home", "data-k": "home", onclick: () => {
          G.s.moved = {};
          refresh();
        } }, t.home)), hud.el),
      h("div", { class: "column" },
        h("section", { class: "card side" }, h("h2", {}, t.countryTitle), h("p", {}, t.countryText),
          ui.select("country", t.country, list, () => G.s.chosen, (v) => {
            G.s.chosen = v;
          }),
          slider("lat", 90, () => now()[1], (v) => move([now()[0], v])), slider("lon", 180, () => now()[0], (v) => move([v, now()[1]]))),
        h("section", { class: "card side" }, h("h2", {}, t.otherTitle), h("p", {}, t.otherText), h("canvas", { id: "small", role: "img" }), ui.select("other", t.other, maps, () => G.s.other, (v) => {
          G.s.other = v;
        })),
        h("section", { class: "card side" }, h("h2", {}, t.showTitle), check("grid"), check("circles"), check("route"),
          ui.select("from", t.from, cities, () => G.s.from, (v) => {
            G.s.from = v;
          }), ui.select("to", t.to, cities, () => G.s.to, (v) => {
            G.s.to = v;
          }), h("p", { id: "way" })),
        h("section", { class: "card side" }, h("h2", {}, t.centreTitle), h("p", {}, t.centreText),
          slider("clon", 180, () => G.s.centre[0], (v) => {
            G.s.centre = [v, G.s.centre[1]];
          }), slider("clat", 90, () => G.s.centre[1], (v) => {
            G.s.centre = [G.s.centre[0], v];
          }), h("div", { class: "seg" }, h("button", { type: "button", "data-k": "here", onclick: () => {
            G.s.centre = tidy(now());
            refresh();
          } }, t.here), h("button", { type: "button", "data-k": "zero", onclick: () => {
            G.s.centre = [0, 0];
            refresh();
          } }, t.zero))),
        h("section", { class: "card side" }, h("h2", {}, t.tableTitle), h("p", {}, t.tableText),
          h("table", { id: "table" }, h("thead", {}, h("tr", {}, t.columns.map((c) => h("th", { scope: "col" }, c)))), h("tbody", {}, Object.keys(MAPS).map((m) => h("tr", { id: `row-${m}` }, h("th", { scope: "row" }, maps[m]), h("td", {}, percent(ERRORS[m].area)), h("td", {}, `${num(deg(ERRORS[m].angle))}°`)))))),
        h("section", { class: "card side" }, h("h2", {}, t.goalsTitle), h("ul", { id: "goals" }, GOALS.map((g) => h("li", { id: `goal-${g.id}` }, h("span", { id: `mark-${g.id}`, class: "mark", role: "img" }), h("div", {}, h("strong", {}, t.goals[g.id][0]), h("p", {}, t.goals[g.id][1])))))))),
    h("p", { class: "card short" }, t.short),
  );
  watch.disconnect();
  [large, small] = ["canvas", "small"].map((id) => {
    const p = makePainter($(id));
    watch.observe($(id));
    p.resize();
    return makeMap(p);
  });
  pointer($("canvas"));
  refresh();
}
function pointer(canvas) {
  const where = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (G.t < 1) return;
    const [x, y] = where(e);
    const code = large.pick(x, y);
    const finger = e.pointerType === "touch";
    // A finger first chooses a country and can then drag it, so that the page can still be scrolled.
    const drag = code && (!finger || code === G.s.chosen);
    if (code) G.s.chosen = code;
    if (drag) G.drag = { code, grip: large.place(x, y), from: now(), at: [x, y], far: false };
    else if (!code && !finger) G.drag = { sea: true, at: [x, y], from: [...G.s.centre] };
    if (G.drag) canvas.setPointerCapture(e.pointerId);
    refresh();
  });
  canvas.addEventListener("pointermove", (e) => {
    const [x, y] = where(e);
    const d = G.drag;
    if (!d) {
      canvas.classList.toggle("near", large.pick(x, y) !== null);
      return;
    }
    if (d.sea) {
      const k = deg(1 / large.scale);
      G.s.centre = tidy([d.from[0] - (x - d.at[0]) * k, d.from[1] + (y - d.at[1]) * k]);
    } else {
      d.far ||= Math.hypot(x - d.at[0], y - d.at[1]) > 5;
      const to = large.place(x, y);
      if (!d.far || !to || !d.grip) return;
      move([d.from[0] + deg(to[0] - d.grip[0]), d.from[1] + deg(to[1] - d.grip[1])]);
    }
    refresh();
  });
  const release = () => {
    G.drag = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1 && large.pick(...where(e.touches[0])) === G.s.chosen) e.preventDefault();
  }, { passive: false });
}
const watch = new ResizeObserver(() => {
  const any = [large, small].map((m) => m?.p.resize()).some(Boolean);
  if (any) draw();
});
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ ...G.s, t: G.t, times: G.v.times, real: G.v.real, bend: G.v.route?.bend ?? null, way: G.v.route?.real ?? null, goals: [...G.done], count: Object.keys(BY).length }),
  /** Where on the canvas a place on the Earth is. */
  find: (lon, lat) => {
    let best = [Infinity, 0, 0];
    for (let y = 4; y < large.p.h; y += 4) for (let x = 4; x < large.p.w; x += 4) {
      const g = large.place(x, y);
      const d = g ? Math.hypot((g[0] - rad(lon)) * Math.cos(rad(lat)), g[1] - rad(lat)) : Infinity;
      if (d < best[0]) best = [d, x, y];
    }
    return best.slice(1);
  },
};
