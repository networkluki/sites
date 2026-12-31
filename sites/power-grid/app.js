// The control room: scenarios, controls, readings, warnings and the result of the day.
import { $, h } from "./dom.js?v=f7d35752ae";
import { makeDrop } from "./drop.js?v=f7d35752ae";
import { AREAS, canJoin, cause, hour, join, LINES, mainIsland, newGrid, NORTH, nuclear, over, reconnect, result, SCENARIOS, step, totals, waiting } from "./model.js?v=f7d35752ae";
import { makePainter } from "./paint.js?v=f7d35752ae";
import { drawScene } from "./scene.js?v=f7d35752ae";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=f7d35752ae";
import { SOURCES } from "./sources.js?v=f7d35752ae";
import { EN } from "./text-en.js?v=f7d35752ae";
import { SV } from "./text-sv.js?v=f7d35752ae";

const G = { grid: null, clock: 0, best: {}, told: "", drop: { mw: 1450, energy: 200, reserve: 1450, reach: 5 } };
const shell = makeShell({ slug: "power-grid", SV, EN, SOURCES, build, sections });
const { S } = shell;
G.best = readBest();
let painter = null;
let hud = null;
let mix = null;

function readBest() {
  try {
    const saved = JSON.parse(shell.load("best") ?? "{}");
    return Object.fromEntries(Object.keys(SCENARIOS).filter((id) => Number.isInteger(saved?.[id]) && saved[id] >= 0 && saved[id] <= 3).map((id) => [id, saved[id]]));
  } catch {
    return {};
  }
}
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const gw = (mw) => `${num(mw / 1000, 1)} GW`;
const time = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
const names = (list) => list.map((i) => AREAS[i].id.toUpperCase()).join(", ");
const words = () => ({ num, gw, time, ...S.t.scene });

// ---- The state in words ---------------------------------------------------------------------------

function advice(g) {
  const w = S.t.say;
  const dark = AREAS.map((_, i) => i).filter((i) => !g.areas[i].alive);
  if (dark.length === 4) return [w.allDark, "bad"];
  const load = g.lines.map((l) => (l.on ? Math.abs(l.flow) / l.limit : 0));
  const worst = load.indexOf(Math.max(...load));
  const hot = load[worst] > 1 ? worst : -1;
  if (hot >= 0) return [fill(g.lines[hot].flow > 0 ? w.hotSouth : w.hotNorth, { line: S.t.lines[hot] }), "bad"];
  const f = g.areas[mainIsland(g)[0]].f;
  if (dark.length) return [fill(w.dark, { areas: names(dark) }), "bad"];
  if (f < 49.5) return [w.veryLow, "bad"];
  if (f > 50.5) return [w.veryHigh, "bad"];
  if (g.lines.some((l) => !l.on)) return [w.split, "warn"];
  if (f < 49.9) return [w.low, "warn"];
  if (f > 50.1) return [w.high, "warn"];
  if (waiting(g)) return [w.waiting, "warn"];
  if (load[worst] > 0.88) return [fill(w.near, { line: S.t.lines[worst] }), "warn"];
  return [w.good, ""];
}
const entry = (e) => fill(S.t.log[e.id], { ...e.values, areas: names(e.values.areas ?? []), line: S.t.lines[e.values.line] ?? "" });

// ---- Refreshing -----------------------------------------------------------------------------------

const draw = () => {
  if (painter?.w) drawScene(painter, G.grid, words(), G.clock);
};
function slow() {
  const g = G.grid;
  const all = totals(g);
  const { t } = S;
  const main = mainIsland(g);
  const f = main ? g.areas[main[0]].f : 0;
  const diff = all.made - all.use;
  const r = result(g);
  hud.update({
    freq: [main ? `${num(f, 2)} Hz` : t.scene.dark, t.hud.aim, Math.abs(f - 50) <= 0.1 ? "good" : Math.abs(f - 50) <= 0.5 ? "warn" : "bad"],
    balance: [`${diff >= 0 ? "+" : "−"}${num(Math.abs(diff))} MW`, `${gw(all.made)} / ${gw(all.use)}`],
    energy: [`${num(all.energy / 1000)} GWs`, t.hud.energyNote],
    band: [`${num(r.share * 100)} %`, t.hud.bandNote],
    lost: [`${num(r.lost)} MWh`, t.hud.lostNote, r.lost > 50 ? "bad" : ""],
    battery: [`${num(g.charge * 100)} %`, Math.abs(all.battery) > 20 ? fill(all.battery > 0 ? t.hud.batteryOut : t.hud.batteryIn, { mw: num(Math.abs(all.battery)) }) : t.hud.batteryRest],
  });
  const parts = { nuclear: all.nuclear, hydro: all.hydro + all.reserve, wind: all.wind, heat: all.heat, gas: all.gas, battery: Math.max(0, all.battery), import: Math.max(0, all.trade), export: Math.max(0, -all.trade), use: all.use };
  for (const [id, mw] of Object.entries(parts)) {
    const [bar, value] = mix[id];
    bar.style.inlineSize = `${Math.min(100, (mw / 26000) * 100)}%`;
    put(value, gw(mw));
  }
  const [text, kind] = over(g) ? [t.over[`s${r.stars}`], r.stars > 1 ? "good" : "bad"] : advice(g);
  put($("say"), text);
  $("say").className = `say ${kind}`;
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${text}`);
  if (G.told !== text && kind === "bad") {
    G.told = text;
    shell.announce(text);
  } else if (kind !== "bad") G.told = "";
  const lines = g.log.slice(-8).reverse();
  const key = lines.map((e) => `${e.minute}${e.id}`).join();
  if ($("log").dataset.key !== `${t.code}${key}`) {
    $("log").dataset.key = `${t.code}${key}`;
    $("log").replaceChildren(...(lines.length ? lines.map((e) => h("li", {}, h("b", {}, time(e.minute)), ` ${entry(e)}`)) : [h("li", {}, t.noLog)]));
  }
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);
const dropUi = makeUi(() => dropUi.sync());
const clock = makeClock({
  step(dt) {
    G.clock += dt;
    step(G.grid, dt);
    if (over(G.grid)) finish();
  },
  draw, slow, done: () => over(G.grid),
});
function finish() {
  const { stars } = result(G.grid);
  const id = G.grid.scenario;
  if (stars <= (G.best[id] ?? -1)) return;
  G.best[id] = stars;
  shell.save("best", JSON.stringify(G.best));
  scenarios();
}
function restart(id = G.grid.scenario) {
  const auto = G.grid?.set.auto ?? true;
  G.grid = newGrid(id, 1);
  G.grid.set.auto = auto;
  G.told = "";
  shell.announce("");
}
const go = () => {
  if (over(G.grid)) restart();
  clock.set(!clock.playing);
  refresh();
};

// ---- Building the page ----------------------------------------------------------------------------

function scenarios() {
  const { t } = S;
  $("scenarios")?.replaceChildren(...Object.keys(SCENARIOS).map((id) => {
    const best = G.best[id];
    return h("button", { type: "button", "data-k": `day-${id}`, "aria-pressed": String(id === G.grid.scenario), onclick: () => {
      clock.set(false);
      restart(id);
      scenarios();
      document.querySelector(`[data-k="day-${id}"]`).focus();
      if (!calm.matches) clock.set(true);
      refresh();
    } }, t.days[id][0], best === undefined ? null : h("span", { class: "stars" }, h("span", { "aria-hidden": "true" }, "★".repeat(best) + "☆".repeat(3 - best)), h("span", { class: "sr" }, fill(t.starText, { n: best })))); }));
  if ($("day-text")) put($("day-text"), t.days[G.grid.scenario][1]);
}
function lineRows(t) {
  return LINES.map((_, k) => {
    const value = h("span", {});
    const button = h("button", { type: "button", "data-k": `join-${k}`, onclick: () => {
      join(G.grid, k);
      refresh();
    } }, t.join);
    ui.also(() => {
      const l = G.grid.lines[k];
      const how = canJoin(G.grid, k);
      put(value, l.on && how === "on" ? `${gw(Math.abs(l.flow))} ${Math.abs(l.flow) < 40 ? "" : l.flow > 0 ? t.south : t.north} · ${t.max} ${gw(l.limit)}` : t.joins[how]);
      button.disabled = how !== "ok" && how !== "start";
      put(button, how === "start" ? t.startUp : t.join);
    });
    return h("div", { class: "line-row" }, h("div", {}, h("b", {}, t.lines[k]), value), button);
  });
}
function build(t) {
  const { ui: _, controls: c } = t;
  const g = () => G.grid;
  ui.clear();
  hud = makeHud(t.hud.title, ["freq", "balance", "energy", "band", "lost", "battery"].map((key) => [key, t.hud[key]]));
  mix = {};
  const sources = Object.entries(t.mix.items).map(([id, name]) => {
    mix[id] = [h("span", { class: `fill ${id}` }), h("span", { class: "value" })];
    return h("div", {}, h("dt", {}, name), h("dd", {}, h("span", { class: "track" }, mix[id][0]), mix[id][1]));
  });
  const slider = (key, max, min = 0, unit = gw, by = 50) => ui.slider(key, c[key], { min, max, step: by, value: () => Math.round(g().set[key] / by) * by, text: unit, set: (v) => { g().set[key] = v; } });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.daysTitle), h("div", { class: "seg", id: "scenarios" }), h("p", { id: "day-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", "aria-label": t.scene.title }),
        clockBar(t, clock, { play: go, restart: () => { restart(); refresh(); } }),
        h("p", { class: "say", id: "say" }),
        hud.el,
        h("section", { class: "card" }, h("h3", {}, t.mix.title), h("dl", { class: "mix" }, sources))),
      h("section", { class: "card side" },
        h("h2", {}, c.title),
        ui.check("auto", c.auto, () => g().set.auto, (v) => { g().set.auto = v; }),
        h("p", { class: "help" }, c.autoHelp),
        slider("hydro", NORTH), h("p", { class: "help" }, c.hydroHelp),
        slider("trade", 5000, -5000, (v) => (Math.abs(v) < 25 ? c.noTrade : `${v > 0 ? c.import : c.export} ${gw(Math.abs(v))}`)),
        slider("flex", 1000), h("p", { class: "help" }, c.flexHelp),
        ui.check("gas", c.gas, () => g().set.gas, (v) => { g().set.gas = v; }),
        ui.check("battery", c.battery, () => g().set.battery, (v) => { g().set.battery = v; }),
        slider("reserve", 3000, 0, (v) => `${num(v)} MW`), h("p", { class: "help" }, c.reserveHelp),
        ui.button("reconnect", c.reconnect, () => reconnect(g()), { off: () => !waiting(g()) }),
        h("div", { class: "see" }, h("h3", {}, t.linesTitle), lineRows(t)),
        h("div", { class: "see" }, h("h3", {}, c.trouble), h("div", { class: "seg" },
          ui.button("make-reactor", c.causes.reactor, () => cause(g(), "reactor"), { off: () => nuclear(g()) === 0 || over(g()) }),
          ui.button("make-gust", c.causes.gust, () => cause(g(), "gust"), { off: () => over(g()) }),
          ui.button("make-line2", c.causes.line2, () => cause(g(), "line2"), { off: () => over(g()) }),
          ui.button("make-factory", c.causes.factory, () => cause(g(), "factory"), { off: () => over(g()) }))),
        h("div", { class: "see" }, h("h3", {}, t.logTitle), h("ol", { id: "log" })))),
    h("p", { class: "card short" }, t.short),
  );
  scenarios();
  painter = makePainter($("canvas"));
  watch.disconnect();
  watch.observe($("canvas"));
  painter.resize();
  refresh();
}
function sections(t, { block }) {
  dropUi.clear();
  const card = makeDrop(t, G.drop, dropUi);
  dropUi.sync();
  return [block(t.drop.title, card)];
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});

restart(new URLSearchParams(location.search).get("day") in SCENARIOS ? new URLSearchParams(location.search).get("day") : "calm");
shell.start();
document.fonts.ready.then(draw);
if (!calm.matches) clock.set(true);
refresh();
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => structuredClone({ ...G.grid, random: null, history: [], hour: hour(G.grid) }),
};
