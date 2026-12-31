// The slice, the magnifying glass and the controls. Everything is worked out again after each change.
import { $, h } from "./dom.js?v=848fff53ac";
import { AIRS, CASES, FASTER, GOALS, look, MOST, rad, room, SLOWER, start, TURN, wrap } from "./model.js?v=848fff53ac";
import { makePainter } from "./paint.js?v=848fff53ac";
import { angleAt, drawScene, grab, HUES } from "./scene.js?v=848fff53ac";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=848fff53ac";
import { SOURCES } from "./sources.js?v=848fff53ac";
import { EN } from "./text-en.js?v=848fff53ac";
import { SV } from "./text-sv.js?v=848fff53ac";

const LONGEST = 240; // hours
const RATE = 2; // hours per second
const G = { kind: "rings", s: { ...start(), ...CASES.rings }, v: null, wave: 1, sending: false, chosen: null, drag: null, done: new Set() };
const shell = makeShell({ slug: "gps-inside", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
let hud = null;
const num = (x, d = 0) => (Object.is(x, -0) ? 0 : x).toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
/** A length with a suitable unit and no more digits than make sense. */
const metres = (m) => (Math.abs(m) >= 1e6 ? `${num(m / 1000, 0)} km` : Math.abs(m) >= 1000 ? `${num(m / 1000, Math.abs(m) < 10000 ? 1 : 0)} km` : `${num(m, Math.abs(m) < 9.95 ? 1 : 0)} m`);
/** Seconds as thousandths or millionths. */
const short = (t) => (Math.abs(t) >= 1e-4 ? `${num(t * 1000, 1)} ms` : `${num(t * 1e6, 1)} µs`);
const degrees = (a) => `${num((a * 180) / Math.PI)}°`;
const turned = () => (Math.PI * 2 * G.s.hours * 3600) / TURN;
for (const id of (shell.load("goals") ?? "").split(",")) if (GOALS.some((g) => g.id === id)) G.done.add(id);

function think() {
  G.v = look(G.s);
  if (G.wave < 1) return;
  for (const g of GOALS) if (!G.done.has(g.id) && g.test(G.s, G.v)) {
    G.done.add(g.id);
    shell.save("goals", [...G.done].join(","));
    shell.announce(fill(S.t.goalDone, { name: S.t.goals[g.id][0] }));
  }
}
function choose(kind) {
  G.kind = kind;
  const c = CASES[kind];
  G.s = { ...start(), ...c, sats: [...c.sats] };
  G.wave = 1;
  G.chosen = null;
  clock.set(false);
}
function draw() {
  if (painter?.w) drawScene(painter, { v: G.v, s: G.s, wave: G.wave, chosen: G.chosen, words: S.t.canvas, metres });
}
const clock = makeClock({
  step: (dt) => {
    if (G.wave < 1) G.wave = Math.min(1, G.wave + dt * 0.4);
    else if (!G.sending) G.s.hours = Math.min(LONGEST, G.s.hours + dt * RATE);
    think();
  }, draw, slow, done: () => (G.sending ? G.wave >= 1 : G.s.hours >= LONGEST),
});

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const { say } = S.t;
  const { s, v } = G;
  if (G.wave < 1) return [say.wave, ""];
  if (!v.found.fix) return [fill(v.found.why === "few" ? say.few[Math.min(2, v.heard.length)] : say.shape, { n: num(v.heard.length), need: num(v.found.need) }), "warn"];
  if (v.wrong > 1000) {
    const why = !s.solve && Math.abs(s.clock) > 1e-6 ? say.clock : say.time;
    return [fill(why, { d: metres(v.wrong) }), "bad"];
  }
  if (s.solve && v.late && Math.abs(v.late) > 1e-6) return [fill(say.onlyTime, { t: short(Math.abs(v.late)), d: metres(Math.max(v.wrong, v.blur)) }), "warn"];
  if (v.blur > 30) return [fill(say.blur, { d: metres(v.blur) }), "warn"];
  if (v.wrong > 8) return [fill(s.city && v.heard.some((h) => h.echo) ? say.echo : say.air, { d: metres(v.wrong) }), "warn"];
  return [fill(say.good, { d: metres(Math.hypot(v.wrong, v.blur)) }), "good"];
}
function slow() {
  const { t } = S;
  const { s, v } = G;
  hud.update({
    error: [v.off ? metres(v.wrong) : "–", v.off ? fill(t.hud.errorNote, { x: metres(Math.abs(v.off[0])), y: metres(Math.abs(v.off[1])) }) : "", v.off ? (v.wrong > 30 ? "bad" : v.wrong > 8 ? "warn" : "good") : ""],
    blur: [v.blur === null ? "–" : `± ${metres(v.blur)}`, t.hud.blurNote],
    heard: [`${num(v.heard.length)} / ${num(s.sats.length)}`, fill(t.hud.heardNote, { n: num(v.found.need) }), v.heard.length < v.found.need ? "bad" : ""],
    time: [v.late === null ? "–" : short(Math.abs(v.late) < 5e-8 ? 0 : v.late), v.late === null ? t.hud.timeOff : t.hud.timeNote],
    days: [num(s.hours / 24, 1), t.hud.daysNote],
  });
  const [text, tone] = told();
  put($("say"), text);
  $("say").className = `say ${tone}`;
  put($("intro"), t.cases[G.kind][1]);
  put($("play"), t.ui[clock.playing && !G.sending ? "pause" : "play"]);
  $("play").disabled = s.hours >= LONGEST;
  $("canvas").setAttribute("aria-label", `${t.scene} ${text}`);
  for (const el of $("cases").children) el.setAttribute("aria-pressed", String(el.dataset.k === `case-${G.kind}`));
  for (let i = 0; i < MOST; i += 1) {
    const row = $(`sat-${i}`);
    row.hidden = i >= s.sats.length;
    const one = v.all[i];
    if (one) put($(`why-${i}`), one.heard ? (one.echo ? t.satEcho : fill(t.satSeen, { d: metres(one.measured) })) : t.satHidden[one.why]);
  }
  $("add").disabled = s.sats.length >= MOST;
  $("drop").disabled = s.sats.length <= 1;
  put($("drift"), fill(t.drift, { t: short(s.hours * 3600 * ((s.speed ? 0 : SLOWER) + (s.gravity ? 0 : FASTER))), d: metres(Math.abs(s.hours * 3600 * 299792458 * ((s.speed ? 0 : SLOWER) + (s.gravity ? 0 : FASTER)))) }));
  for (const g of GOALS) {
    $(`goal-${g.id}`).className = G.done.has(g.id) ? "done" : "";
    put($(`mark-${g.id}`), G.done.has(g.id) ? "✓" : "○");
    $(`mark-${g.id}`).setAttribute("aria-label", G.done.has(g.id) ? t.reached : t.notReached);
  }
  ui.sync();
}
const refresh = () => {
  think();
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Building the page ----------------------------------------------------------------------------

function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["error", "blur", "heard", "time", "days"].map((k) => [k, t.hud[k]]));
  const bar = clockBar(t, clock, {
    play: () => {
      const going = clock.playing && !G.sending;
      G.sending = false;
      G.wave = 1;
      clock.set(false);
      if (!going) clock.set(true);
      refresh();
    },
    restart: () => {
      G.s.hours = 0;
      G.wave = 1;
      clock.set(false);
      refresh();
    }, speeds: [0.5, 1, 4, 12],
  });
  bar.append(h("button", { type: "button", "data-k": "send", onclick: () => {
    G.sending = true;
    G.wave = calm.matches ? 1 : 0;
    clock.set(G.wave < 1);
    refresh();
  } }, t.send));
  const set = (key) => (value) => {
    G.s[key] = value;
  };
  const check = (key) => ui.check(`is-${key}`, t.checks[key], () => G.s[key], set(key));
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.casesTitle), h("div", { class: "seg", id: "cases" }, Object.keys(CASES).map((k) => h("button", { type: "button", "data-k": `case-${k}`, onclick: () => {
      choose(k);
      shell.save("case", k);
      refresh();
    } }, t.cases[k][0]))), h("p", { id: "intro" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" }, h("canvas", { id: "canvas", role: "img" }), bar, h("p", { class: "say", id: "say" }), hud.el),
      h("div", { class: "column" },
        h("section", { class: "card side" }, h("h2", {}, t.phoneTitle),
          ui.slider("clock", t.clock, { min: -10, max: 10, step: 0.1, value: () => G.s.clock * 1000, text: (v) => `${num(v, 1)} ms`, set: (v) => {
            G.s.clock = v / 1000;
          } }), check("solve"),
          ui.choice("air", t.air, Object.fromEntries(Object.keys(AIRS).map((k) => [k, t.airs[k]])), () => G.s.air, set("air")),
          check("city"), check("echo")),
        h("section", { class: "card side" }, h("h2", {}, t.timeTitle), h("p", {}, t.timeText), check("speed"), check("gravity"), check("mixed"), h("p", { id: "drift" })),
        h("section", { class: "card side" }, h("h2", {}, t.satsTitle), h("p", {}, t.satsText),
          h("div", { class: "seg" }, h("button", { type: "button", id: "add", "data-k": "add", onclick: () => {
            if (G.s.sats.length < MOST) G.s.sats.push(wrap(room(G.s.sats.map((a) => a + turned())) - turned()));
            refresh();
          } }, t.add), h("button", { type: "button", id: "drop", "data-k": "drop", onclick: () => {
            if (G.s.sats.length > 1) G.s.sats.pop();
            G.chosen = null;
            refresh();
          } }, t.drop)),
          Array.from({ length: MOST }, (_, i) => {
            const dot = h("i", { "aria-hidden": "true" }, String(i + 1));
            dot.style.backgroundColor = HUES[i];
            return h("div", { class: "sat", id: `sat-${i}`, onfocusin: () => {
              G.chosen = i;
              draw();
            }, onfocusout: () => {
              G.chosen = null;
              draw();
            } }, dot, ui.slider(`sat${i}`, fill(t.sat, { n: i + 1 }), { min: -180, max: 180, step: 1, value: () => Math.round((wrap((G.s.sats[i] ?? 0) + turned()) * 180) / Math.PI), text: (v) => degrees(rad(v)), set: (v) => {
              G.s.sats[i] = wrap(rad(v) - turned());
            } }), h("small", { id: `why-${i}` }));
          })),
        h("section", { class: "card side" }, h("h2", {}, t.goalsTitle), h("ul", { id: "goals" }, GOALS.map((g) => h("li", { id: `goal-${g.id}` }, h("span", { id: `mark-${g.id}`, class: "mark", role: "img" }), h("div", {}, h("strong", {}, t.goals[g.id][0]), h("p", {}, t.goals[g.id][1])))))))),
    h("p", { class: "card short" }, t.short),
  );
  const canvas = $("canvas");
  painter = makePainter(canvas);
  const where = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  canvas.addEventListener("pointerdown", (e) => {
    const i = grab(painter, G.v.all, ...where(e));
    if (i === null) return;
    G.drag = i;
    G.chosen = i;
    canvas.setPointerCapture(e.pointerId);
    refresh();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (G.drag === null) {
      canvas.classList.toggle("near", grab(painter, G.v.all, ...where(e)) !== null);
      return;
    }
    G.s.sats[G.drag] = wrap(angleAt(painter, ...where(e)) - turned());
    refresh();
  });
  const release = () => {
    G.drag = null;
    G.chosen = null;
    refresh();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  // A finger on a satellite moves it; anywhere else it scrolls the page.
  canvas.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1 && grab(painter, G.v.all, ...where(e.touches[0])) !== null) e.preventDefault();
  }, { passive: false });
  watch.disconnect();
  watch.observe(canvas);
  painter.resize();
  refresh();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
const saved = shell.load("case");
if (saved && Object.hasOwn(CASES, saved)) choose(saved);
think();
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ kind: G.kind, ...G.s, sats: G.s.sats.map((a) => Math.round((wrap(a + turned()) * 180) / Math.PI)), wave: G.wave, wrong: G.v.wrong, blur: G.v.blur, late: G.v.late, heard: G.v.heard.length, goals: [...G.done] }),
};
