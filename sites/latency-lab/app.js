// The lab: settings, events, the picture and the charts.
import { chart, drawBend, drawTime } from "./charts.js?v=20e3c90364";
import { $, h } from "./dom.js?v=20e3c90364";
import { anySlow, DEFAULTS, makeService, meanTime, numbers, SCENARIOS, usage } from "./model.js?v=20e3c90364";
import { makePainter } from "./paint.js?v=20e3c90364";
import { drawService, launch } from "./scene.js?v=20e3c90364";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=20e3c90364";
import { SOURCES } from "./sources.js?v=20e3c90364";
import { EN } from "./text-en.js?v=20e3c90364";
import { SV } from "./text-sv.js?v=20e3c90364";

const G = { scenario: "calm", service: null, flying: [], history: [], next: 0, event: null, parts: 100, slowShare: 1, mean: null, stats: null };
const shell = makeShell({ slug: "latency-lab", SV, EN, SOURCES, build, sections: tail });
const { S } = shell;
let painter = null;
let hud = null;
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const time = (s) => (s === null ? "–" : s < 0.9995 ? `${num(s * 1000)} ms` : `${num(s, 1)} s`);
const percent = (x) => x.toLocaleString(S.t.locale, { style: "percent" });

// ---- The service ----------------------------------------------------------------------------------

function start(id = G.scenario) {
  const { set, event } = SCENARIOS[id];
  G.scenario = id;
  G.service = makeService(set, 7);
  G.event = event ? { ...event } : null;
  Object.assign(G, { flying: [], history: [], next: 0, mean: null, stats: numbers(G.service) });
}
function step(dt) {
  const s = G.service;
  s.step(dt);
  launch(G.flying, s.show.splice(0), s.now);
  if (G.event && s.now >= G.event.at) {
    s.happen(G.event.id, G.event.seconds);
    shell.announce(S.t.events[G.event.id]);
    G.event = null;
  }
  while (s.now >= G.next) {
    G.next += 0.5;
    G.stats = numbers(s);
    const n = G.stats;
    G.history.push([n.p50, n.p99, n.good, n.tried]);
    if (G.history.length > 120) G.history.shift();
    G.mean = s.done.length ? s.done.reduce((a, d) => a + d[1], 0) / s.done.length : null;
  }
}
const draw = () => {
  if (painter?.w) drawService(painter, { service: G.service, flying: G.flying, now: G.service.now }, S.t.scene);
};
/** Slower than reality when the speed is below 1, faster above; one second is one second at 1. */
const clock = makeClock({ step, draw, slow });

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const w = S.t.say;
  const s = G.service;
  const n = G.stats;
  const use = usage(s.set);
  if (n.slow) return [w.slow, "warn"];
  if (s.now < 1) return [w.start, ""];
  if (n.lost > 0.4 && use < 1 && n.tried > s.set.load * 1.6) return [fill(w.storm, { use: num(use * 100), x: num(n.tried / s.set.load, 1) }), "bad"];
  if (s.set.cache > 0 && s.warm < 0.7) return [w.cold, "warn"];
  if (use >= 1 && n.lost > 0.5) return [s.set.limit ? w.fullLimit : w.fullLost, "bad"];
  if (use >= 1) return [w.full, "bad"];
  if (n.lost > 0.02) return [w.recover, "warn"];
  if (use > 0.8) return [w.busy, "warn"];
  if (n.queue > 15) return [w.drain, "warn"];
  return [w.calm, "good"];
}
function slow() {
  const { t } = S;
  const s = G.service;
  const n = G.stats;
  const use = usage(s.set);
  hud.update({
    p50: [time(n.p50), t.hud.p50Note],
    p99: [time(n.p99), t.hud.p99Note, n.p99 > 1 ? "warn" : ""],
    good: [`${num(n.good)} / ${num(s.set.load)}`, fill(t.hud.goodNote, { n: num(n.tried) }), n.good < s.set.load * 0.6 && s.now > 2 ? "bad" : ""],
    lost: [percent(n.lost), t.hud.lostNote, n.lost > 0.02 ? "bad" : ""],
    use: [percent(use), t.hud.useNote, use >= 1 ? "bad" : use > 0.8 ? "warn" : ""],
    wasted: [num(s.count.wasted), t.hud.wastedNote, s.count.wasted > 20 ? "warn" : ""],
  });
  const [text, kind] = told();
  put($("say"), text);
  $("say").className = `say ${kind}`;
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${text}`);
  drawTime($("times"), G.history.map((r) => r.slice(0, 2)), ["p50", "p99"], 0.5, fill(t.timesAlt, { p50: time(n.p50), p99: time(n.p99) }), time, t.minute);
  drawTime($("rates"), G.history.map((r) => r.slice(2)), ["good", "tried"], 20, fill(t.ratesAlt, { good: num(n.good), tried: num(n.tried) }), (v) => num(v), t.minute);
  const job = s.set.job * s.set.slow;
  const mean = G.mean === null || s.set.cache > 0 ? null : G.mean;
  drawBend($("bend"), (r) => meanTime(s.set.servers, job, r), job, [use, mean], fill(t.bendAlt, { use: num(use * 100) }), time);
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  for (const b of $("scenarios").children) b.setAttribute("aria-pressed", String(b.dataset.k === `scenario-${G.scenario}`));
  put($("scenario-text"), t.scenarios[G.scenario][1]);
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Building the page ----------------------------------------------------------------------------

function tail(t) {
  const out = h("p", { class: "say", id: "tail", role: "status" });
  const make = (id, label, min, max, get, set, words) => {
    const input = h("input", { type: "range", id: `c-${id}`, "data-k": id, min: String(min), max: String(max), step: "1" });
    const value = h("output", { for: `c-${id}` });
    const show = () => {
      put(value, words(get()));
      input.setAttribute("aria-valuetext", words(get()));
      put(out, fill(t.tail.result, { n: num(100 * anySlow(G.parts, G.slowShare / 100), 0) }));
    };
    input.value = String(get());
    input.addEventListener("input", () => {
      set(Number(input.value));
      show();
    });
    show();
    return h("div", { class: "field" }, h("div", { class: "row" }, h("label", { for: `c-${id}` }, label), value), input);
  };
  return [h("section", { class: "block" }, h("h2", {}, t.tail.title), h("p", {}, t.tail.text), h("div", { class: "card tail" },
    make("parts", t.tail.parts, 1, 200, () => G.parts, (v) => { G.parts = v; }, (v) => num(v)),
    make("share", t.tail.share, 1, 20, () => G.slowShare, (v) => { G.slowShare = v; }, (v) => percent(v / 100)), out))];
}
const set = (key) => (v) => { G.service.set[key] = v; };
const is = (key) => () => G.service.set[key];
function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["p50", "p99", "good", "lost", "use", "wasted"].map((key) => [key, t.hud[key]]));
  const bar = clockBar(t, clock, {
    play: () => {
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      start();
      refresh();
    }, speeds: [0.1, 0.5, 1, 3],
  });
  const legend = (...rows) => h("p", { class: "legend" }, rows.map(([cls, text]) => h("span", { class: cls }, text)));
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.scenariosTitle), h("div", { class: "seg", id: "scenarios" }, Object.keys(SCENARIOS).map((id) => h("button", { type: "button", "data-k": `scenario-${id}`, onclick: () => {
      start(id);
      shell.save("scenario", id);
      if (!calm.matches) clock.set(true);
      refresh();
    } }, t.scenarios[id][0]))), h("p", { id: "scenario-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", "aria-label": t.scene.title }),
        h("p", { class: "legend dots" }, ["fresh", "again", "dead", "ok", "bad"].map((id) => h("span", { class: id }, t.legend[id]))),
        bar,
        h("p", { class: "say", id: "say" }),
        h("div", { class: "seg events" }, ui.button("slow", t.happen.slow, () => G.service.happen("slow", 6), { off: () => G.service.now < G.service.slowUntil }), ui.button("flush", t.happen.flush, () => G.service.happen("flush"), { off: () => !G.service.set.cache })),
        hud.el),
      h("section", { class: "card side" },
        h("h2", {}, t.toolsTitle),
        ui.slider("load", t.set.load, { min: 2, max: 120, step: 1, value: is("load"), text: (v) => fill(t.perSecond, { n: num(v) }), set: set("load") }),
        ui.slider("servers", t.set.servers, { min: 1, max: 12, step: 1, value: is("servers"), text: (v) => num(v), set: set("servers") }),
        ui.slider("job", t.set.job, { min: 20, max: 400, step: 10, value: () => Math.round(G.service.set.job * 1000), text: (v) => `${num(v)} ms`, set: (v) => { G.service.set.job = v / 1000; } }),
        ui.slider("cache", t.set.cache, { min: 0, max: 95, step: 5, value: () => Math.round(G.service.set.cache * 100), text: (v) => percent(v / 100), set: (v) => { G.service.set.cache = v / 100; } }),
        h("div", { class: "see" }, h("h3", {}, t.clientTitle),
          ui.slider("timeout", t.set.timeout, { min: 0.5, max: 5, step: 0.5, value: is("timeout"), text: (v) => `${num(v, 1)} s`, set: set("timeout") }),
          ui.slider("tries", t.set.tries, { min: 0, max: 5, step: 1, value: is("tries"), text: (v) => (v ? num(v) : t.never), set: set("tries") })),
        h("div", { class: "see" }, h("h3", {}, t.shieldTitle),
          ui.slider("limit", t.set.limit, { min: 0, max: 100, step: 5, value: is("limit"), text: (v) => (v ? num(v) : t.noLimit), set: set("limit") }),
          ...["drop", "backoff", "budget"].map((id) => [ui.check(id, t.set[id], is(id), set(id)), h("p", { class: "help" }, t.about[id])]).flat()))),
    h("div", { class: "charts" },
      h("div", { class: "card" }, h("h3", {}, t.timesTitle), legend(["p50", t.p50], ["p99", t.p99]), chart("times")),
      h("div", { class: "card" }, h("h3", {}, t.ratesTitle), legend(["good", t.good], ["tried", t.tried]), chart("rates")),
      h("div", { class: "card" }, h("h3", {}, t.bendTitle), chart("bend"), h("p", { class: "help" }, t.bendHelp))),
    h("p", { class: "card short" }, t.short),
  );
  painter = makePainter($("canvas"));
  watch.disconnect();
  watch.observe($("canvas"));
  painter.resize();
  refresh();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
const wanted = new URLSearchParams(location.search).get("scenario") ?? shell.load("scenario");
start(Object.hasOwn(SCENARIOS, wanted ?? "") ? wanted : "calm");
shell.start();
document.fonts.ready.then(draw);
if (!calm.matches) clock.set(true);
refresh();
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ scenario: G.scenario, now: G.service.now, set: { ...DEFAULTS, ...G.service.set }, warm: G.service.warm, ...G.stats, count: { ...G.service.count } }),
};
