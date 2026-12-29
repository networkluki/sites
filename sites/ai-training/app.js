// The page itself: experiments as tabs, the clock, controls, readings, language and appearance.
import { $, ext, h } from "./dom.js?v=9c951987c2";
import focus from "./exp-focus.js?v=9c951987c2";
import game from "./exp-game.js?v=9c951987c2";
import hill from "./exp-hill.js?v=9c951987c2";
import net from "./exp-net.js?v=9c951987c2";
import teach from "./exp-teach.js?v=9c951987c2";
import tokens from "./exp-tokens.js?v=9c951987c2";
import words from "./exp-words.js?v=9c951987c2";
import { fill, number } from "./format.js?v=9c951987c2";
import { SOURCES } from "./sources.js?v=9c951987c2";
import { EN } from "./text-en.js?v=9c951987c2";
import { SV } from "./text-sv.js?v=9c951987c2";
import { makePainter } from "./view.js?v=9c951987c2";

const NS = "sites.ai-training.";
const root = document.documentElement;
const EXPERIMENTS = [net, hill, tokens, words, focus, teach, game];
const oneOf = (x, list, other) => (list.includes(x) ? x : other);
const load = (key) => {
  try {
    return localStorage.getItem(NS + key);
  } catch {
    return null; // storage is blocked; the page works without it
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(NS + key, value);
  } catch {
    /* see load */
  }
};
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const wanted = new URLSearchParams(location.search).get("x");
const S = {
  t: oneOf(load("lang"), ["sv", "en"], navigator.language?.startsWith("sv") ? "sv" : "en") === "sv" ? SV : EN,
  theme: oneOf(load("theme"), ["auto", "dark", "light"], "auto"),
  size: oneOf(load("size"), ["s", "m", "l"], "m"),
  exp: EXPERIMENTS.find((e) => e.id === wanted) ?? net,
  speed: 1, playing: false, states: {}, quiz: {},
};
for (const e of EXPERIMENTS) S.states[e.id] = e.make();
const painter = makePainter($("canvas"));
const state = () => S.states[S.exp.id];
/** Starts the experiment over with the choices kept, and leaves the focus where it was. */
function again() {
  const key = document.activeElement?.dataset.k;
  restart();
  if (key) document.querySelector(`[data-k="${key}"]`)?.focus();
  if (!calm.matches) setPlaying(true);
}
/** A new start value: the same state object goes back to the beginning, so that a slider can be dragged. */
function renew() {
  Object.assign(state(), S.exp.make(state()));
}
/** What the experiments need to know and may do: start over, start over at rest, and announce an event. */
const ctx = () => ({ t: S.t, x: S.t.exp[S.exp.id], again, renew, tell: (event) => announce(S.t.exp[S.exp.id].events[event] ?? "") });
const still = () => S.exp.still?.(state()) ?? false;

// ---- Drawing and readings -----------------------------------------------------------------------

let syncs = []; // functions that bring the controls up to date with the state
function draw() {
  if (!painter.w) return;
  painter.clear();
  S.exp.draw(painter, state(), ctx());
}
const put = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
function readings() {
  const c = ctx();
  for (const [key, value, note = ""] of S.exp.hud(state(), c)) {
    const box = $(`hud-${key}`);
    put(box.querySelector("dd span"), value);
    put(box.querySelector("small"), note);
  }
  const text = S.exp.say(state(), c);
  put($("say"), text);
  $("canvas").setAttribute("aria-label", `${c.x.title}. ${text}`);
  for (const sync of syncs) sync();
  put($("play"), S.t.ui[S.playing ? "pause" : "play"]);
  $("play").hidden = still();
  $("speed").hidden = still();
}
const refresh = () => {
  draw();
  readings();
};
const announce = (text) => put($("status"), text);

// ---- Clock --------------------------------------------------------------------------------------

let last = 0;
let next = 0; // the waiting animation frame, so that a pause really ends the loop
let shown = 0;
function step(dt) {
  const s = state();
  if (S.exp.done(s)) return;
  const event = S.exp.step(s, dt, ctx());
  if (event) announce(ctx().x.events[event] ?? "");
  if (S.exp.done(s)) setPlaying(false);
}
function frame(now) {
  if (!S.playing) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt * S.speed);
  draw();
  if (now - shown > 120 || !S.playing) {
    shown = now;
    readings();
  }
  if (S.playing) next = requestAnimationFrame(frame);
}
function setPlaying(on) {
  if (on === S.playing || (on && still())) return;
  S.playing = on;
  put($("play"), S.t.ui[on ? "pause" : "play"]);
  cancelAnimationFrame(next);
  if (on) {
    last = performance.now();
    next = requestAnimationFrame(frame);
  }
}
function restart() {
  S.states[S.exp.id] = S.exp.make(state());
  announce("");
  controls();
  refresh();
}
function toggle() {
  if (S.playing) return setPlaying(false);
  if (S.exp.done(state())) restart();
  return setPlaying(true);
}

// ---- Controls -----------------------------------------------------------------------------------

const ui = {
  slider(key, label, { min, max, step: by, value, text, set, off = () => false }) {
    const input = h("input", { type: "range", id: `c-${key}`, "data-k": key, min: String(min), max: String(max), step: String(by) });
    const out = h("output", { for: `c-${key}` });
    const sync = () => {
      const v = value();
      if (document.activeElement !== input || S.playing) input.value = String(v);
      input.disabled = off();
      const words = text(Number(v));
      put(out, words);
      input.setAttribute("aria-valuetext", words);
    };
    input.addEventListener("input", () => {
      set(Number(input.value));
      refresh();
    });
    syncs.push(sync);
    return h("div", { class: "field" }, h("div", { class: "row" }, h("label", { for: `c-${key}` }, label), out), input);
  },
  choice(key, label, options, value, set) {
    const buttons = Object.entries(options).map(([id, name]) => h("button", { type: "button", "data-k": `${key}-${id}`, onclick: () => {
      set(id);
      refresh();
    } }, name));
    syncs.push(() => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(options)[i] === value()))));
    return h("div", { class: "field", role: "group", "aria-labelledby": `l-${key}` }, h("span", { class: "name", id: `l-${key}` }, label), h("div", { class: "seg" }, buttons));
  },
  text(key, label, { most, value, set }) {
    const input = h("input", { type: "text", id: `c-${key}`, "data-k": key, maxlength: String(most), autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
    input.addEventListener("input", () => {
      set(input.value);
      refresh();
    });
    syncs.push(() => {
      if (document.activeElement !== input && input.value !== value()) input.value = value();
    });
    return h("div", { class: "field" }, h("label", { class: "name", for: `c-${key}` }, label), input);
  },
  checks: (key, label, options, values) => h("fieldset", {}, h("legend", {}, label), Object.entries(options).map(([id, name]) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: values[id], "data-k": `${key}-${id}`, onchange: (e) => {
    values[id] = e.target.checked;
    refresh();
  } }), name))),
  name: (label) => h("p", { class: "name" }, label),
  /** A button whose text and state follow the experiment. It keeps the focus when it cannot be used. */
  action(key, text, run, off = () => false, look = "") {
    const el = h("button", { type: "button", "data-k": key, class: look, onclick: () => {
      if (off()) return;
      run();
      refresh();
    } });
    syncs.push(() => {
      put(el, text());
      el.setAttribute("aria-disabled", String(Boolean(off())));
    });
    return el;
  },
  toggle(key, label, value, set) {
    const input = h("input", { type: "checkbox", "data-k": key, onchange: () => {
      set(input.checked);
      refresh();
    } });
    syncs.push(() => { input.checked = value(); });
    return h("label", { class: "check" }, input, label);
  },
  /** A group that is only there when it makes sense. If it held the focus, the heading gets it. */
  only(when, ...children) {
    const el = h("div", { class: "group" }, children);
    syncs.push(() => {
      const hide = !when();
      if (hide && !el.hidden && el.contains(document.activeElement)) $("exp-title").focus();
      el.hidden = hide;
    });
    return el;
  },
  restart: () => restart(),
  /** A line of text that follows the state; empty means hidden. A live one is read out when it changes. */
  note(key, text, live = true) {
    const el = h("p", { class: "help", "data-k": key, ...(live && { role: "status" }) });
    syncs.push(() => {
      put(el, text());
      el.hidden = !el.textContent;
    });
    return el;
  },
};
function controls() {
  const { t } = S;
  const c = ctx();
  const w = c.x;
  syncs = [];
  const at = EXPERIMENTS.indexOf(S.exp);
  $("side").replaceChildren(
    h("h2", { id: "exp-title", tabindex: "-1" }, w.title),
    h("p", {}, w.intro),
    ...S.exp.controls(state(), c, ui),
    h("div", { class: "see" }, h("h3", {}, t.ui.see), h("ul", {}, w.see.map((x) => h("li", {}, x)))),
    ...(at < EXPERIMENTS.length - 1 ? [h("button", { type: "button", class: "next", "data-k": "next", onclick: () => {
      choose(EXPERIMENTS[at + 1]);
      $("exp-title").focus();
    } }, `${t.ui.next}: ${t.exp[EXPERIMENTS[at + 1].id].tab} →`)] : []),
  );
}
function build() {
  const { t } = S;
  const w = ctx().x;
  $("tabs").replaceChildren(...EXPERIMENTS.map((e, i) => h("button", { type: "button", role: "tab", id: `tab-${e.id}`, "aria-controls": "panel", "aria-selected": String(e === S.exp), tabindex: e === S.exp ? "0" : "-1", onclick: () => choose(e), onkeydown: (event) => {
    const n = EXPERIMENTS.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(EXPERIMENTS[to]);
    $(`tab-${EXPERIMENTS[to].id}`).focus();
  } }, h("span", { class: "no", "aria-hidden": "true" }, String(i + 1)), t.exp[e.id].tab)));
  $("panel").setAttribute("aria-labelledby", `tab-${S.exp.id}`);
  $("panel").dataset.x = S.exp.id;
  $("bar").replaceChildren(
    h("button", { type: "button", class: "primary", id: "play", "data-k": "play", onclick: () => { toggle(); readings(); } }, t.ui.play),
    h("button", { type: "button", "data-k": "restart", onclick: restart }, t.ui.restart),
    h("label", { class: "inline", id: "speed" }, t.ui.speed, h("select", { "data-k": "speed", onchange: (e) => { S.speed = Number(e.target.value); } }, [0.25, 0.5, 1, 2].map((v) => h("option", { value: String(v), selected: v === S.speed }, `${number(v, t)}×`)))),
  );
  $("hud").replaceChildren(...S.exp.hud(state(), ctx()).map(([key]) => h("div", { id: `hud-${key}` }, h("dt", {}, w.hud[key]), h("dd", {}, h("span", {}), h("small", {})))));
  controls();
  refresh();
}
function choose(e) {
  if (e === S.exp) return;
  setPlaying(false);
  S.exp = e;
  announce("");
  const url = new URL(location.href);
  url.searchParams.set("x", e.id);
  history.replaceState(null, "", url);
  build();
  if (!calm.matches && !S.exp.done(state())) setPlaying(true);
}

// ---- The rest of the page -----------------------------------------------------------------------

function more() {
  const { t } = S;
  const list = (items) => h("ul", { class: "bullets" }, items.map((x) => h("li", {}, x)));
  const score = h("p", { class: "score", id: "score", role: "status" });
  const count = () => {
    const answers = Object.entries(S.quiz);
    put(score, answers.length ? fill(t.quiz.score, { n: answers.filter(([i, a]) => t.quiz.items[i][1] === a).length, all: t.quiz.items.length }) : "");
  };
  const question = ([claim, truth, why], i) => {
    const answer = h("p", { class: "answer" });
    const buttons = [true, false].map((v) => h("button", { type: "button", "data-k": `q${i}-${v}`, onclick: () => {
      S.quiz[i] = v;
      show();
    } }, v ? t.quiz.yes : t.quiz.no));
    const item = h("li", { class: "card" }, h("p", { class: "claim" }, claim), h("div", { class: "seg" }, buttons), answer);
    const show = () => {
      const given = S.quiz[i];
      buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(given === (n === 0))));
      if (given !== undefined) {
        answer.className = `answer ${given === truth ? "good" : "bad"}`;
        put(answer, `${given === truth ? `✓ ${t.quiz.right}` : `✗ ${t.quiz.wrong}`} ${why}`);
      }
      count();
    };
    show();
    return item;
  };
  const steps = ({ title, items }) => h("section", { class: "block" }, h("h2", {}, title), h("ol", { class: "history" }, items.map(([name, text]) => h("li", {}, h("strong", {}, name), h("p", {}, text)))));
  $("more").replaceChildren(
    h("section", { class: "block" }, h("h2", {}, t.kinds.title), h("div", { class: "cards" }, t.kinds.items.map(([name, text, url, link]) => h("div", { class: "card" }, h("h3", {}, name), h("p", {}, text), url && h("a", { class: "go", href: url }, link))))),
    steps(t.path),
    steps(t.history),
    h("section", { class: "block" }, h("h2", {}, t.quiz.title), h("ul", { class: "cards quiz" }, t.quiz.items.map(question)), score),
    h("section", { class: "block" }, h("h2", {}, t.known.title), h("div", { class: "cards two" }, h("div", { class: "card" }, h("h3", {}, t.known.yes), list(t.known.items)), h("div", { class: "card" }, h("h3", {}, t.known.no), list(t.known.open)))),
    h("section", { class: "block" }, h("h2", {}, t.model.title), list(t.model.items)),
    h("section", { class: "block" }, h("h2", {}, t.sources), h("ul", { class: "bullets sources" }, SOURCES.map((s) => h("li", {}, ext(s.url, s.title))))),
  );
}
const look = () => {
  root.dataset.theme = S.theme;
  root.dataset.size = S.size;
};
function display() {
  const w = S.t.display;
  const pick = (key, label, options) => h("label", { class: "field" }, h("span", { class: "name" }, label), h("select", { "data-set": key, onchange: (e) => {
    S[key] = e.target.value;
    save(key, S[key]);
    look();
  } }, Object.entries(options).map(([id, name]) => h("option", { value: id, selected: id === S[key] }, name))));
  $("display-body").replaceChildren(pick("theme", w.theme, w.themes), pick("size", w.size, w.sizes));
}
function language() {
  const { t } = S;
  const word = (path) => path.split(".").reduce((o, k) => o[k], t);
  root.lang = t.code;
  document.title = t.title;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = word(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", word(el.dataset.i18nLabel));
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === t.code));
  announce("");
  display();
  build();
  more();
}

// ---- Start --------------------------------------------------------------------------------------

for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => {
  S.t = b.dataset.lang === "sv" ? SV : EN;
  save("lang", S.t.code);
  language();
});
$("display").addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  $("display").open = false;
  $("display").querySelector("summary").focus();
});
document.addEventListener("click", (e) => {
  if (!$("display").contains(e.target)) $("display").open = false;
});
const canvas = $("canvas");
document.addEventListener("visibilitychange", () => { last = performance.now(); });

look();
language();
new ResizeObserver(() => {
  if (painter.resize()) draw();
}).observe(canvas);
document.fonts.ready.then(draw);
root.dataset.ready = "true";
if (!calm.matches) setPlaying(true);
/** For the tests: moves the current experiment n steps of 1/60 s, whatever the clock does. */
window.__aiTraining = {
  run(n) {
    setPlaying(false);
    for (let i = 0; i < n; i += 1) step(1 / 60);
    refresh();
  },
  state: () => structuredClone(state()),
};
