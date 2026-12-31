// What surrounds the simulation: language, appearance, saved choices, the clock, controls, quiz and sources.
import { $, ext, h } from "./dom.js?v=af8c828c98";

const root = document.documentElement;
const oneOf = (x, list, other) => (list.includes(x) ? x : other);
export const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
export const put = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};

/** build(t) makes the simulation's own elements; sections(t) may add blocks before the quiz. */
export function makeShell({ slug, SV, EN, SOURCES, build, sections = () => [] }) {
  const NS = `sites.${slug}.`;
  const load = (key) => {
    try {
      return localStorage.getItem(NS + key);
    } catch {
      return null; // storage is blocked; the page works without it
    }
  };
  const save = (key, value) => {
    try {
      if (value === null) localStorage.removeItem(NS + key);
      else localStorage.setItem(NS + key, value);
    } catch {
      /* see load */
    }
  };
  const S = {
    t: oneOf(load("lang"), ["sv", "en"], navigator.language?.startsWith("sv") ? "sv" : "en") === "sv" ? SV : EN,
    theme: oneOf(load("theme"), ["auto", "dark", "light"], "auto"),
    size: oneOf(load("size"), ["s", "m", "l"], "m"),
    quiz: {},
  };
  const announce = (text) => put($("status"), text);

  function quiz(t) {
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
      return h("li", { class: "card" }, h("p", { class: "claim" }, claim), h("div", { class: "seg" }, buttons), answer);
    };
    return block(t.quiz.title, h("ul", { class: "cards quiz" }, t.quiz.items.map(question)), score);
  }
  const block = (title, ...rest) => h("section", { class: "block" }, h("h2", {}, title), ...rest);
  const list = (items) => h("ul", { class: "bullets" }, items.map((x) => h("li", {}, x)));
  const cards = (items) => h("div", { class: "cards" }, items.map(([name, text, url, link]) => h("div", { class: "card" }, h("h3", {}, name), h("p", {}, text), url && h("a", { class: "go", href: url }, link))));

  function more() {
    const { t } = S;
    $("more").replaceChildren(
      ...sections(t, { block, list, cards }),
      block(t.learn.title, cards(t.learn.items)),
      quiz(t),
      block(t.model.title, list(t.model.items)),
      block(t.sources, h("ul", { class: "bullets sources" }, SOURCES.map((s) => h("li", {}, ext(s.url, s.title))))),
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
    build(t);
    more();
  }
  function start() {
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
    look();
    language();
    root.dataset.ready = "true";
  }
  return { S, load, save, announce, start, more };
}

/** A clock with one single animation loop. step(dt) gets seconds; draw() each frame; slow() about eight times a second. */
export function makeClock({ step, draw, slow, done = () => false, change = () => {} }) {
  const c = { playing: false, speed: 1 };
  let last = 0;
  let next = 0;
  let shown = 0;
  const frame = (now) => {
    if (!c.playing) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt * c.speed);
    if (done()) c.set(false);
    draw();
    if (now - shown > 120 || !c.playing) {
      shown = now;
      slow();
    }
    if (c.playing) next = requestAnimationFrame(frame);
  };
  c.set = (on) => {
    if (on === c.playing) return;
    c.playing = on;
    cancelAnimationFrame(next);
    if (on) {
      last = performance.now();
      next = requestAnimationFrame(frame);
    }
    change(on);
  };
  /** For the tests: n steps of 1/60 s, whatever the real clock does. */
  c.run = (n) => {
    c.set(false);
    for (let i = 0; i < n && !done(); i += 1) step(1 / 60);
    draw();
    slow();
  };
  document.addEventListener("visibilitychange", () => { last = performance.now(); });
  return c;
}

/** Controls that follow the state. Call sync() whenever something may have changed. */
export function makeUi(refresh) {
  let syncs = [];
  const act = (run) => () => {
    run();
    refresh();
  };
  return {
    clear: () => { syncs = []; },
    sync: () => { for (const s of syncs) s(); },
    also: (s) => { syncs.push(s); },
    slider(key, label, { min, max, step, value, text, set, off = () => false }) {
      const input = h("input", { type: "range", id: `c-${key}`, "data-k": key, min: String(min), max: String(max), step: String(step) });
      const out = h("output", { for: `c-${key}` });
      input.addEventListener("input", act(() => set(Number(input.value))));
      syncs.push(() => {
        const v = value();
        if (Number(input.value) !== v) input.value = String(v);
        input.disabled = off();
        const words = text(v);
        put(out, words);
        if (input.getAttribute("aria-valuetext") !== words) input.setAttribute("aria-valuetext", words);
      });
      return h("div", { class: "field" }, h("div", { class: "row" }, h("label", { for: `c-${key}` }, label), out), input);
    },
    choice(key, label, options, value, set) {
      const ids = Object.keys(options);
      const buttons = ids.map((id) => h("button", { type: "button", "data-k": `${key}-${id}`, onclick: act(() => set(id)) }, options[id]));
      syncs.push(() => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(ids[i] === String(value())))));
      return h("div", { class: "field", role: "group", "aria-labelledby": `l-${key}` }, h("span", { class: "name", id: `l-${key}` }, label), h("div", { class: "seg" }, buttons));
    },
    select(key, label, options, value, set) {
      const box = h("select", { id: `c-${key}`, "data-k": key }, Object.entries(options).map(([id, name]) => h("option", { value: id }, name)));
      box.addEventListener("change", act(() => set(box.value)));
      syncs.push(() => { box.value = String(value()); });
      return h("div", { class: "field" }, h("label", { for: `c-${key}` }, label), box);
    },
    check(key, label, value, set) {
      const box = h("input", { type: "checkbox", "data-k": key });
      box.addEventListener("change", act(() => set(box.checked)));
      syncs.push(() => { box.checked = value(); });
      return h("label", { class: "check" }, box, label);
    },
    button(key, label, run, { off = () => false, cls = "" } = {}) {
      const b = h("button", { type: "button", "data-k": key, class: cls, onclick: act(run) }, label);
      syncs.push(() => { b.disabled = off(); });
      return b;
    },
  };
}
/** The bar with play, restart and speed. */
export function clockBar(t, clock, { play, restart, speeds = [0.5, 1, 2, 4] }) {
  const go = h("button", { type: "button", class: "primary", id: "play", "data-k": "play", onclick: play }, t.ui[clock.playing ? "pause" : "play"]);
  return h("div", { class: "bar", role: "group", "aria-label": t.ui.run }, go,
    h("button", { type: "button", "data-k": "restart", onclick: restart }, t.ui.restart),
    h("label", { class: "inline" }, t.ui.speed, h("select", { "data-k": "speed", onchange: (e) => { clock.speed = Number(e.target.value); } }, speeds.map((v) => h("option", { value: String(v), selected: v === clock.speed }, `${v.toLocaleString(t.locale)}×`)))));
}
/** Readings: rows of [key, label]. update({ key: [value, note, tone] }). */
export function makeHud(label, rows) {
  const cells = Object.fromEntries(rows.map(([key]) => [key, [h("span", {}), h("small", {})]]));
  const el = h("dl", { class: "hud", "aria-label": label }, rows.map(([key, name]) => h("div", { id: `hud-${key}` }, h("dt", {}, name), h("dd", {}, cells[key]))));
  return { el, update(values) {
    for (const [key, [value, note = "", tone = ""]] of Object.entries(values)) {
      const [big, small] = cells[key];
      put(big, value);
      put(small, note);
      if (big.className !== tone) big.className = tone;
    }
  } };
}
