// The workshop, the launch pad and what went wrong.
import { $, h } from "./dom.js?v=fe924c42d6";
import { ENGINES, FUEL, launch, MISSIONS, MOST, PRESETS, SPACE, stars, sums } from "./model.js?v=fe924c42d6";
import { makePainter } from "./paint.js?v=fe924c42d6";
import { drawClose, drawMap } from "./scene.js?v=fe924c42d6";
import { clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=fe924c42d6";
import { SOURCES } from "./sources.js?v=fe924c42d6";
import { EN } from "./text-en.js?v=fe924c42d6";
import { SV } from "./text-sv.js?v=fe924c42d6";

const PACE = 10; // seconds of flight per second on the screen
const TILT = Math.PI / 36;
const START = { space: "probe", orbit: "single", station: "double", tv: "double", moon: "double", apollo: "triple" };
const G = { mission: "space", rocket: null, turn: 0.6, auto: true, flight: null, view: { k: 1 }, best: {}, told: "" };
const shell = makeShell({ slug: "rocket-builder", SV, EN, SOURCES, build });
const { S } = shell;
let near = null;
let far = null;
let hud = null;
const num = (x, d = 0) => (Object.is(Math.round(x * 10 ** d), -0) ? 0 : x).toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const km = (m) => (m === Infinity ? S.t.away : `${num(Math.abs(m) < 1e5 ? m / 1000 : Math.round(m / 1000), Math.abs(m) < 1e5 ? 1 : 0)} km`);

// ---- The rocket -----------------------------------------------------------------------------------

/** Only rockets that the page itself could have built are taken from storage. */
function sound(r, id) {
  const ok = r && Array.isArray(r.stages) && r.stages.length >= 1 && r.stages.length <= MOST.stages && r.stages.every((s) => s && Object.hasOwn(ENGINES, s.engine) && Number.isInteger(s.engines) && s.engines >= 1 && s.engines <= MOST.engines && FUEL.includes(s.fuel));
  return ok ? { payload: MISSIONS[id].payload, stages: r.stages.map(({ engine, engines, fuel }) => ({ engine, engines, fuel })) } : null;
}
function stored(id) {
  try {
    return sound(JSON.parse(shell.load(`rocket.${id}`)), id);
  } catch {
    return null;
  }
}
const preset = (id, mission) => sound(PRESETS[id], mission);
for (const id of Object.keys(MISSIONS)) {
  const n = Number(shell.load(`stars.${id}`));
  if ([1, 2, 3].includes(n)) G.best[id] = n;
}
function ready() {
  clock.set(false);
  G.flight = launch(G.rocket, { mission: G.mission, turn: G.turn, steer: G.auto ? "auto" : "self" });
  G.view = { k: 1 };
  G.told = "";
}
function choose(id) {
  G.mission = id;
  G.rocket = stored(id) ?? preset(START[id], id);
  shell.save("mission", id);
  ready();
}
/** After a change of the rocket the old flight is over. */
function changed() {
  shell.save(`rocket.${G.mission}`, JSON.stringify(G.rocket));
  ready();
}
function step(dt) {
  const w = G.flight;
  w.step(dt * PACE);
  for (const e of w.events.splice(0)) {
    G.told = e;
    shell.announce(S.t.events[e]);
  }
  if (w.over) {
    if (w.over === "won") {
      G.best[G.mission] = Math.max(G.best[G.mission] ?? 0, stars(G.rocket, G.mission));
      shell.save(`stars.${G.mission}`, G.best[G.mission]);
    }
    shell.announce(verdict()[0]);
  }
}
function draw() {
  G.view.k = clock.playing ? 0.08 : 1;
  if (near?.w) drawClose(near, G.rocket, G.flight, G.view, S.t.scene.over);
  if (far?.w) drawMap(far, G.flight, G.mission, G.view, S.t.scene);
}
const clock = makeClock({ step, draw, slow, done: () => Boolean(G.flight.over) });

// ---- In words -------------------------------------------------------------------------------------

function verdict() {
  const w = S.t.say;
  const f = G.flight;
  const o = f.orbit();
  const v = { top: km(f.top), high: km(o.high), low: km(o.low), left: num(f.fuel.at(-1) / 1000, 1), dv: num(sums(G.rocket).dv), need: num(MISSIONS[G.mission].need) };
  return [fill(f.over === "won" ? w[`won-${f.reached}`] : w[f.over], v), f.over === "won" ? "good" : "bad"];
}
function told() {
  const w = S.t.say;
  const f = G.flight;
  if (f.over) return verdict();
  if (!f.time) {
    const s = sums(G.rocket);
    if (s.stages[0].lift <= 1) return [w.tooHeavy, "warn"];
    if (s.dv < MISSIONS[G.mission].need * 0.97) return [fill(w.tooLittle, { dv: num(s.dv), need: num(MISSIONS[G.mission].need) }), "warn"];
    return [w.ready, ""];
  }
  if (!f.up) return [w.waiting, "warn"];
  if (!f.burning) return [w.coasting, "warn"];
  return [w[G.told] ?? w.up, ""];
}
function slow() {
  const { t } = S;
  const f = G.flight;
  const o = f.orbit();
  const s = sums(G.rocket);
  hud.update({
    height: [km(Math.max(0, f.height())), f.height() >= SPACE ? t.hud.inSpace : t.hud.heightNote],
    speed: [`${num(f.up ? f.speed() : 0)} m/s`, fill(t.hud.speedNote, { n: num((f.up ? f.speed() : 0) * 3.6) })],
    orbit: [f.up ? `${km(Math.max(0, o.high))}` : "–", f.up ? (o.low > 0 ? fill(t.hud.low, { n: km(o.low) }) : t.hud.falls) : t.hud.orbitNote],
    force: [num(f.time ? f.g : 1, 1), fill(t.hud.forceNote, { n: num(f.q / 1000) })],
    fuel: [G.rocket.stages[f.stage] ? `${num(f.fuel[f.stage] / 1000, 1)} t` : "–", fill(t.hud.fuelNote, { n: f.stage + 1, all: G.rocket.stages.length })],
    time: [`${Math.floor(f.time / 60)}:${String(Math.floor(f.time % 60)).padStart(2, "0")}`, t.hud.timeNote],
  });
  const [text, kind] = told();
  put($("say"), text);
  $("say").className = `say ${kind}`;
  put($("play"), clock.playing ? t.ui.pause : f.time && !f.over ? t.ui.resume : t.ui.play);
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${fill(t.scene.alt, { h: km(Math.max(0, f.height())), v: num(f.up ? f.speed() : 0), n: f.stage + 1 })}`);
  $("map").setAttribute("aria-label", `${t.scene.map}. ${f.up ? fill(t.scene.mapAlt, { high: km(o.high), low: km(o.low) }) : ""}`);
  for (const el of $("missions").children) {
    const id = el.dataset.k.slice(8);
    el.setAttribute("aria-pressed", String(id === G.mission));
    const n = G.best[id] ?? 0;
    put(el.lastChild, "★".repeat(n) + "☆".repeat(3 - n));
    el.setAttribute("aria-label", `${t.missions[id][0]}, ${fill(t.stars, { n })}`);
  }
  put($("mission-text"), t.missions[G.mission][1]);
  const { need, light } = MISSIONS[G.mission];
  put($("total"), fill(t.total, { mass: num(s.mass / 1000, s.mass < 1e5 ? 1 : 0), pay: num(G.rocket.payload, G.rocket.payload % 1 ? 1 : 0) }));
  put($("dv"), fill(t.dv, { n: num(s.dv), need: num(need) }));
  $("dv-bar").value = Math.min(1, s.dv / need);
  put($("light"), fill(t.light, { a: num(light[0]), b: num(light[1]) }));
  G.rocket.stages.forEach((x, i) => {
    const q = s.stages[i];
    put($(`lift-${i}`), fill(t.lift, { n: num(q.lift, 2), dv: num(q.dv), s: num(q.burn) }));
    $(`lift-${i}`).className = `help ${i === 0 && q.lift <= 1 ? "bad" : ""}`;
  });
  $("result").hidden = f.over !== "won";
  if (f.over === "won") {
    const n = stars(G.rocket, G.mission);
    put($("got"), "★".repeat(n) + "☆".repeat(3 - n));
    $("got").setAttribute("aria-label", fill(t.stars, { n }));
    put($("got-text"), n === 3 ? t.result.best : fill(t.result.less, { n: num(light[0]) }));
    $("next").hidden = G.mission === Object.keys(MISSIONS).at(-1);
  }
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Building the page ----------------------------------------------------------------------------

function tilt(by) {
  if (G.auto) return;
  G.flight.angle = Math.max(-Math.PI / 2, Math.min(Math.PI, G.flight.angle + by));
}
/** The stages are drawn anew only when their number or the language changes, so that sliders keep the focus. */
function workshop(focus = null) {
  const { t } = S;
  ui.clear();
  const edit = (run) => (v) => {
    run(v);
    changed();
  };
  const list = G.rocket.stages.map((s, i) => h("fieldset", { class: "part" }, h("legend", {}, fill(t.stage, { n: i + 1 })),
    ui.select(`engine-${i}`, t.engine, Object.fromEntries(Object.keys(ENGINES).map((e) => [e, t.engines[e][0]])), () => s.engine, edit((v) => {
      if (Object.hasOwn(ENGINES, v)) s.engine = v;
    })),
    h("p", { class: "help", id: `about-${i}` }),
    ui.slider(`engines-${i}`, t.number, { min: 1, max: MOST.engines, step: 1, value: () => s.engines, text: (v) => num(v), set: edit((v) => { s.engines = v; }) }),
    ui.slider(`fuel-${i}`, t.fuel, { min: 0, max: FUEL.length - 1, step: 1, value: () => FUEL.indexOf(s.fuel), text: (v) => `${num(FUEL[v])} t`, set: edit((v) => { s.fuel = FUEL[v]; }) }),
    h("p", { class: "help", id: `lift-${i}` }),
    G.rocket.stages.length > 1 ? h("button", { type: "button", "data-k": `drop-${i}`, onclick: () => {
      G.rocket.stages.splice(i, 1);
      changed();
      workshop("add");
    } }, fill(t.dropStage, { n: i + 1 })) : null));
  $("stages").replaceChildren(...list.reverse());
  ui.also(() => G.rocket.stages.forEach((s, i) => $(`about-${i}`) && put($(`about-${i}`), S.t.engines[s.engine][1])));
  $("fly").replaceChildren(
    ui.check("auto", t.auto, () => G.auto, (v) => {
      G.auto = v;
      G.flight.steer = v ? "auto" : "self";
    }), h("p", { class: "help" }, t.autoHelp),
    ui.slider("turn", t.turn, { min: 0, max: 1, step: 0.1, value: () => G.turn, text: (v) => t.turns[v < 0.35 ? 0 : v < 0.75 ? 1 : 2], set: (v) => {
      G.turn = v;
      ready();
    }, off: () => !G.auto }), h("p", { class: "help" }, t.turnHelp),
    h("div", { class: "seg" }, ui.button("tilt-left", t.tilt[0], () => tilt(TILT), { off: () => G.auto }), ui.button("tilt-right", t.tilt[1], () => tilt(-TILT), { off: () => G.auto })));
  refresh();
  $("add").disabled = G.rocket.stages.length >= MOST.stages;
  if (focus) ($("add").disabled ? $("play") : $("add")).focus();
}
function build(t) {
  hud = makeHud(t.hud.title, ["height", "speed", "orbit", "force", "fuel", "time"].map((k) => [k, t.hud[k]]));
  const bar = clockBar(t, clock, {
    play: () => {
      if (G.flight.over) ready();
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      ready();
      refresh();
    }, speeds: [0.1, 0.5, 1, 2, 5],
  });
  const go = (id) => {
    choose(id);
    workshop();
    $("play").focus();
  };
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.missionsTitle), h("div", { class: "seg", id: "missions" }, Object.keys(MISSIONS).map((id) => h("button", { type: "button", "data-k": `mission-${id}`, onclick: () => go(id) }, h("span", {}, t.missions[id][0]), h("span", { class: "stars" })))), h("p", { id: "mission-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("div", { class: "views" }, h("canvas", { id: "canvas", role: "img", tabindex: "0", "aria-label": t.scene.title }), h("canvas", { id: "map", role: "img", "aria-label": t.scene.map })), bar,
        h("p", { class: "say", id: "say" }),
        h("div", { class: "card", id: "result", hidden: true }, h("p", { class: "big", id: "got", role: "img" }), h("p", { id: "got-text" }), h("button", { type: "button", id: "next", class: "primary", onclick: () => {
          const ids = Object.keys(MISSIONS);
          go(ids[ids.indexOf(G.mission) + 1]);
        } }, t.next)),
        hud.el,
        h("section", { class: "card", id: "flying" }, h("h2", {}, t.flyTitle), h("div", { id: "fly" }))),
      h("section", { class: "card side" }, h("h2", {}, t.workshop),
        h("p", { id: "total" }), h("div", { class: "field" }, h("label", { for: "dv-bar", id: "dv" }), h("progress", { id: "dv-bar", max: "1" })), h("p", { class: "help", id: "light" }),
        h("div", { class: "seg", role: "group", "aria-label": t.ready }, Object.keys(PRESETS).map((id) => h("button", { type: "button", "data-k": `preset-${id}`, onclick: () => {
          G.rocket = preset(id, G.mission);
          changed();
          workshop();
        } }, t.presets[id]))),
        h("button", { type: "button", id: "add", "data-k": "add", onclick: () => {
          G.rocket.stages.push({ engine: "vacuum", engines: 1, fuel: 5 });
          changed();
          workshop("add");
        } }, t.add),
        h("div", { id: "stages" }))),
    h("p", { class: "card short" }, t.short),
  );
  near = makePainter($("canvas"));
  far = makePainter($("map"));
  watch.disconnect();
  watch.observe($("canvas"));
  watch.observe($("map"));
  $("canvas").addEventListener("keydown", (e) => {
    const by = { ArrowLeft: TILT, ArrowRight: -TILT }[e.key];
    if (!by || G.auto) return;
    e.preventDefault();
    tilt(by);
  });
  near.resize();
  far.resize();
  workshop();
}
const watch = new ResizeObserver(() => {
  if ([near, far].map((p) => p?.resize()).some(Boolean)) draw();
});
const wanted = [new URLSearchParams(location.search).get("mission"), shell.load("mission")].find((v) => Object.hasOwn(MISSIONS, v ?? ""));
choose(wanted ?? "space");
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => {
    const f = G.flight;
    return { mission: G.mission, rocket: structuredClone(G.rocket), height: f.height(), speed: f.speed(), stage: f.stage, time: f.time, over: f.over, angle: f.angle, auto: G.auto, turn: G.turn, best: { ...G.best } };
  },
};
