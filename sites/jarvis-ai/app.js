// The page itself: the conversation, the pretend house, the trace, timers, voice, language and appearance.
import { handle } from "./brain.js?v=ee16a60fb3";
import { FIRST, plan } from "./builder.js?v=ee16a60fb3";
import { $, ext, h, svg } from "./dom.js?v=ee16a60fb3";
import { HEAT, newWorld, ROOMS } from "./skills.js?v=ee16a60fb3";
import { SOURCES } from "./sources.js?v=ee16a60fb3";
import { beep, canListen, canSpeak, hush, listen, speak, stopListening, wake } from "./speech.js?v=ee16a60fb3";
import { EN } from "./text-en.js?v=ee16a60fb3";
import { SV } from "./text-sv.js?v=ee16a60fb3";
import { pack, unpack } from "./world.js?v=ee16a60fb3";

const NS = "sites.jarvis-ai.";
const MOST_LINES = 60;
const root = document.documentElement;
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
const S = {
  t: oneOf(load("lang"), ["sv", "en"], navigator.language?.startsWith("sv") ? "sv" : "en") === "sv" ? SV : EN,
  theme: oneOf(load("theme"), ["auto", "dark", "light"], "auto"),
  size: oneOf(load("size"), ["s", "m", "l"], "m"),
  world: unpack(load("world")),
  steps: [], quiz: {}, role: "home", parts: { ...FIRST }, chips: 0,
  aloud: false, beep: load("beep") !== "no", micOk: load("mic") === "yes", mood: "idle",
};
const put = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");
const span = (seconds) => {
  const { units } = S.t;
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return [hours && units.h(hours), minutes && units.m(minutes), (rest || seconds === 0) && units.s(rest)].filter(Boolean).join(" ");
};
const say = (key, values) => {
  const text = S.t.replies[key];
  return typeof text === "function" ? text(values) : fill(text, values);
};
const context = () => ({ t: S.t, lang: S.t.code, locale: S.t.locale, now: new Date(), random: Math.random, say, span, name: (group, id) => S.t.names[group][id], word: (id) => S.t.words[id] });

// ---- The conversation ---------------------------------------------------------------------------

let calmDown = 0;
function mood(state) {
  S.mood = state;
  $("ring").dataset.state = state;
  put($("mood"), S.t.ui.states[state]);
}
function line(who, text, buttons = []) {
  const log = $("log");
  const row = h("li", { class: who, lang: S.t.code }, h("strong", {}, S.t.ui[who]), h("p", {}, text));
  if (buttons.length) {
    row.append(h("div", { class: "chips" }, buttons.map((b) => h("button", { type: "button", "data-say": b, onclick: () => {
      log.focus();
      send(b);
    } }, b))));
  }
  log.append(row);
  while (log.children.length > MOST_LINES) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
}
function answer(text, buttons) {
  line("jarvis", text, buttons);
  clearTimeout(calmDown);
  const rest = () => S.mood === "speaking" && mood("idle");
  mood("speaking");
  if (S.aloud) speak(text, S.t.locale, rest);
  else calmDown = setTimeout(rest, 1400);
}
/** Everything the person says goes through here, written, spoken or pressed. */
function send(raw) {
  if (!raw.trim()) return;
  for (const old of $("log").querySelectorAll(".chips")) old.remove(); // old questions can no longer be answered
  line("you", raw.trim());
  const result = handle(S.world, raw, context());
  S.steps = result.steps;
  answer(result.text, result.buttons);
  sync();
}
function trace() {
  const { names } = S.t.trace;
  $("trace").replaceChildren(...Object.keys(names).flatMap((kind) => {
    const found = S.steps.filter(([k]) => k === kind);
    return (found.length ? found : [[kind, "–"]]).map(([, text]) => h("li", { class: found.length ? kind : `${kind} idle`, "data-step": kind }, h("strong", {}, names[kind]), kind === "act" && found.length ? h("code", {}, text) : h("span", {}, text)));
  }));
}
function chips() {
  const { examples, ui } = S.t;
  const some = Array.from({ length: 5 }, (_, i) => examples[(S.chips + i) % examples.length]);
  $("chips").replaceChildren(...some.map((x) => h("button", { type: "button", "data-say": x, onclick: () => send(x) }, x)), h("button", { type: "button", class: "plain", "data-k": "more", onclick: () => {
    S.chips = (S.chips + 5) % examples.length;
    chips();
    $("chips").querySelector('[data-k="more"]').focus();
  } }, ui.more));
}

// ---- Voice --------------------------------------------------------------------------------------

function hear() {
  hush();
  mood("listening");
  put($("mic"), S.t.ui.micStop);
  listen(S.t.locale, {
    text: send,
    error: (code) => note(S.t.ui.micErrors[code] ?? S.t.ui.micErrors.other),
    end: () => {
      put($("mic"), S.t.ui.mic);
      if (S.mood === "listening") mood("idle");
    },
  });
}
const note = (text) => put($("mic-note"), text);
function mic() {
  if (S.mood === "listening") return stopListening();
  note("");
  if (S.micOk) return hear();
  $("consent").hidden = false;
  return $("consent").querySelector("button").focus();
}
function extra() {
  const { ui } = S.t;
  const close = () => {
    $("consent").hidden = true;
    $("mic").focus();
  };
  const check = (key, label, on, set) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: on, "data-k": key, onchange: (e) => set(e.target.checked) }), label);
  put($("mic"), ui[S.mood === "listening" ? "micStop" : "mic"]);
  $("mic").hidden = !canListen;
  $("say").placeholder = ui.placeholder;
  $("talk-extra").replaceChildren(
    h("div", { class: "notice", id: "consent", hidden: true }, h("p", {}, ui.consent), h("div", { class: "seg" },
      h("button", { type: "button", class: "primary", "data-k": "mic-yes", onclick: () => {
        S.micOk = true;
        save("mic", "yes");
        close();
        hear();
      } }, ui.consentYes),
      h("button", { type: "button", "data-k": "mic-no", onclick: close }, ui.consentNo))),
    h("p", { class: "help", id: "mic-note", role: "status" }, canListen ? "" : ui.noMic),
    h("div", { class: "checks" },
      canSpeak && check("aloud", ui.speak, S.aloud, (on) => {
        S.aloud = on;
        if (!on) hush();
      }),
      check("beep", ui.beep, S.beep, (on) => {
        S.beep = on;
        save("beep", on ? "yes" : "no");
      })),
  );
}

// ---- The house ----------------------------------------------------------------------------------

let syncs = [];
/** Brings everything that shows the world up to date, and saves it. */
function sync() {
  for (const f of syncs) f();
  trace();
  save("world", pack(S.world));
}
function change(f) {
  const { home } = S.world;
  S.world.before = structuredClone(home);
  f(home);
  sync();
}
/** A list of things with a button to remove each one; it is only rebuilt when it has changed. */
function things(title, none, id, items, name, remove, text) {
  const list = h("ul", { class: "things", id });
  const empty = h("p", { class: "help" }, none);
  const heading = h("h3", { tabindex: "-1" }, title);
  let before = "";
  syncs.push(() => {
    const all = items();
    const now = JSON.stringify(all);
    if (now !== before) {
      const at = [...list.querySelectorAll("button")].indexOf(document.activeElement);
      before = now;
      list.replaceChildren(...all.map((x) => h("li", {}, h("span", { class: x.done ? "done" : "" }), h("button", { type: "button", "aria-label": fill(name, { text: x.label || x.text || span(x.seconds) }), onclick: () => {
        remove(x);
        sync();
      } }, "×"))));
      if (at >= 0) (list.querySelectorAll("button")[Math.min(at, all.length - 1)] ?? heading).focus();
    }
    [...list.children].forEach((li, i) => put(li.firstChild, text(all[i])));
    empty.hidden = all.length > 0;
    list.hidden = all.length === 0;
  });
  return h("div", { class: "group" }, heading, empty, list);
}
const left = (x) => Math.max(0, Math.ceil((x.end - Date.now()) / 1000));
const clock = (n) => [...(n >= 3600 ? [Math.floor(n / 3600)] : []), Math.floor(n / 60) % 60, n % 60].map((v, i) => (i ? String(v).padStart(2, "0") : v)).join(":");
function house() {
  const { ui, names } = S.t;
  const w = () => S.world;
  syncs = [];
  const tile = (key, label, on, words, flip) => {
    const state = h("small", {});
    const el = h("button", { type: "button", class: "tile", "data-k": key, onclick: () => change(flip) }, h("span", {}, label), state);
    syncs.push(() => {
      el.setAttribute("aria-pressed", String(on()));
      put(state, words[on() ? 0 : 1]);
    });
    return el;
  };
  const heat = h("output", { id: "heat" });
  syncs.push(() => put(heat, fill(ui.degrees, { n: w().home.heat })));
  const step = (key, label, by, sign) => {
    const el = h("button", { type: "button", "data-k": key, "aria-label": label, onclick: () => {
      const to = w().home.heat + by;
      if (to >= HEAT.least && to <= HEAT.most) change((x) => { x.heat = to; });
    } }, sign);
    syncs.push(() => el.setAttribute("aria-disabled", String(w().home.heat === (by < 0 ? HEAT.least : HEAT.most))));
    return el;
  };
  const servers = Object.keys(w().servers).map((id) => {
    const state = h("dd", {});
    const row = h("div", { "data-server": id }, h("dt", {}, names.servers[id]), state);
    syncs.push(() => {
      row.className = w().servers[id].state;
      put(state, `${w().servers[id].state === "ok" ? "✓" : "!"} ${names.states[w().servers[id].state]}`);
    });
    return row;
  });
  const done = h("p", { class: "help", role: "status" });
  $("house").replaceChildren(
    h("h2", {}, ui.house), h("p", { class: "help" }, ui.houseHelp),
    h("div", { class: "tiles" },
      ROOMS.map((r) => tile(r, names.rooms[r], () => w().home.lights[r], [ui.on, ui.off], (x) => { x.lights[r] = !x.lights[r]; })),
      tile("door", ui.door, () => w().home.locked, [ui.locked, ui.unlocked], (x) => { x.locked = !x.locked; }),
      tile("alarm", ui.alarm, () => w().home.alarm, [ui.on, ui.off], (x) => { x.alarm = !x.alarm; })),
    h("div", { class: "row", role: "group", "aria-label": ui.heat }, h("span", { class: "name" }, ui.heat), h("span", { class: "stepper" }, step("colder", ui.colder, -1, "−"), heat, step("warmer", ui.warmer, 1, "+"))),
    things(ui.timers, ui.noTimers, "timers", () => w().timers, ui.stopTimer, (x) => { w().timers = w().timers.filter((y) => y !== x); }, (x) => `${clock(left(x))}${x.label ? ` · ${x.label}` : ""}`),
    things(ui.list, ui.noList, "notes", () => w().notes, ui.remove, (x) => { w().notes = w().notes.filter((y) => y !== x); }, (x) => x.text),
    h("div", { class: "group" }, h("h3", {}, ui.servers), h("dl", { class: "servers" }, servers)),
    h("button", { type: "button", class: "next", "data-k": "reset", onclick: () => {
      S.world = newWorld();
      S.steps = [];
      sync();
      put(done, ui.resetDone);
    } }, ui.reset), done,
  );
  const help = h("p", { class: "help", role: "status" });
  const options = ui.levels.map((name, i) => h("button", { type: "button", "data-k": `level-${i}`, onclick: () => {
    w().level = i;
    w().wait = null; // a question asked under the old rule no longer counts
    sync();
  } }, name));
  syncs.push(() => {
    options.forEach((b, i) => b.setAttribute("aria-pressed", String(i === w().level)));
    put(help, ui.levelHelp[w().level]);
  });
  $("level").replaceChildren(h("div", { class: "group", role: "group", "aria-labelledby": "level-title" }, h("h3", { id: "level-title" }, ui.level), h("div", { class: "seg" }, options), help));
}

/** Runs once a second: shows what is left and announces the timers that have ended. */
function tick(late = false) {
  const w = S.world;
  if (!w.timers.length) return;
  const over = w.timers.filter((x) => x.end <= Date.now());
  if (over.length) {
    w.timers = w.timers.filter((x) => !over.includes(x));
    for (const x of over) answer(late === true ? say("ringLate", { label: x.label || span(x.seconds) }) : say(x.label ? "ringLabel" : "ring", x));
    if (S.beep) beep();
    save("world", pack(w));
  }
  for (const f of syncs) f();
}

// ---- The rest of the page -----------------------------------------------------------------------

const list = (items) => h("ul", { class: "bullets" }, items.map((x) => h("li", {}, x)));
const block = (id, title, ...rest) => h("section", { class: "block", id }, h("h2", {}, title), rest);
/** Buttons where one is chosen, and a part of the page that follows the choice. */
function chooser(key, label, options, value, set, show) {
  const buttons = Object.entries(options).map(([id, name]) => h("button", { type: "button", "data-k": `${key}-${id}`, onclick: () => {
    set(id);
    paint();
    show();
  } }, name));
  const paint = () => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(options)[i] === value())));
  paint();
  return h("div", { class: "field", role: "group", "aria-label": label }, h("span", { class: "name" }, label), h("div", { class: "seg" }, buttons));
}
function can() {
  const { can: x, ui } = S.t;
  return block("can", x.title, h("p", {}, x.intro), h("div", { class: "cards" }, x.groups.map(([title, items]) => h("div", { class: "card" }, h("h3", {}, title), h("ul", { class: "can" }, items.map(([mark, text, command]) => h("li", {}, h("p", {}, text), h("p", { class: `mark ${mark}` }, x.marks[mark]), command && h("button", { type: "button", "data-try": command, onclick: () => {
    $("log").focus({ preventScroll: true });
    $("talk-title").scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" });
    send(command);
  } }, `${ui.try}: ${command}`))))))));
}
function use() {
  const x = S.t.use;
  const box = h("div", { class: "card", id: "day", role: "status" });
  const show = () => {
    const r = x.roles[S.role];
    box.replaceChildren(h("h3", {}, r.name), h("ol", { class: "history" }, r.day.map(([time, text]) => h("li", {}, h("strong", {}, time), h("p", {}, text)))), h("p", {}, h("strong", {}, `${x.good}: `), r.good), h("p", {}, h("strong", {}, `${x.care}: `), r.care));
  };
  show();
  return block("use", x.title, h("p", {}, x.intro), chooser("role", x.pick, Object.fromEntries(Object.entries(x.roles).map(([id, r]) => [id, r.name])), () => S.role, (id) => { S.role = id; }, show), box);
}
function builder() {
  const x = S.t.build;
  const box = h("div", { class: "card", id: "plan", role: "status" });
  const show = () => {
    const p = plan(S.parts);
    box.replaceChildren(
      h("h3", {}, x.leaves), p.leaves.length ? list(p.leaves.map((k) => x.leavesItems[k])) : h("p", {}, x.leavesNone),
      h("h3", {}, x.offline), h("p", {}, p.offline ? x.offlineYes : x.offlineNo),
      h("h3", {}, x.need), list(p.needs.map((k) => x.needs[k])),
      h("h3", {}, x.steps), h("ol", { class: "bullets" }, p.steps.map((k) => h("li", {}, x.stepItems[k]))),
    );
  };
  show();
  return block("build", x.title, h("p", {}, x.intro), h("div", { class: "cards two" }, h("div", { class: "card" }, Object.entries(x.parts).map(([part, [name, options]]) => chooser(part, name, options, () => S.parts[part], (id) => { S.parts[part] = id; }, show))), box));
}
function quiz() {
  const x = S.t.quiz;
  const score = h("p", { class: "score", id: "score", role: "status" });
  const count = () => {
    const given = Object.entries(S.quiz);
    put(score, given.length ? fill(x.score, { n: given.filter(([i, a]) => x.items[i][1] === a).length, all: x.items.length }) : "");
  };
  const question = ([claim, truth, why], i) => {
    const reply = h("p", { class: "answer", role: "status" });
    const buttons = [true, false].map((v) => h("button", { type: "button", "data-k": `q${i}-${v}`, onclick: () => {
      S.quiz[i] = v;
      show();
      count();
    } }, v ? x.yes : x.no));
    const show = () => {
      const given = S.quiz[i];
      buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(given === (n === 0))));
      if (given === undefined) return;
      reply.className = `answer ${given === truth ? "good" : "bad"}`;
      put(reply, `${given === truth ? `✓ ${x.right}` : `✗ ${x.wrong}`} ${why}`);
    };
    show();
    return h("li", { class: "card" }, h("p", { class: "claim" }, claim), h("div", { class: "seg" }, buttons), reply);
  };
  const section = block("quiz", x.title, h("ul", { class: "cards quiz" }, x.items.map(question)), score);
  count();
  return section;
}
function more() {
  const { t } = S;
  $("more").replaceChildren(
    can(), use(),
    block("how", t.how.title, h("ol", { class: "cards" }, t.how.items.map(([name, text]) => h("li", { class: "card" }, h("h3", {}, name), h("p", {}, text))))),
    builder(),
    block("safe", t.safe.title, h("div", { class: "cards two" }, h("div", { class: "card" }, h("h3", {}, t.safe.yes), list(t.safe.items)), h("div", { class: "card" }, h("h3", {}, t.safe.no), list(t.safe.open)))),
    quiz(),
    block("name", t.name.title, h("p", {}, t.name.text)),
    block("model", t.model.title, list(t.model.items)),
    block("links", t.links.title, h("ul", { class: "links" }, t.links.items.map(([name, url]) => h("li", {}, h("a", { class: "go", href: url }, name))))),
    block("sources", t.sources, h("ul", { class: "bullets sources" }, SOURCES.map((s) => h("li", { lang: "en" }, ext(s.url, s.title))))),
  );
}

// ---- Language and appearance --------------------------------------------------------------------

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
  const at = (path) => path.split(".").reduce((o, k) => o[k], t);
  root.lang = t.code;
  document.title = t.title;
  for (const el of document.querySelectorAll("[data-i18n]")) put(el, at(el.dataset.i18n));
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", at(el.dataset.i18nLabel));
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === t.code));
  display();
  extra();
  chips();
  house();
  more();
  mood(S.mood);
  sync();
}
for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => {
  if (b.dataset.lang === S.t.code) return;
  stopListening();
  hush();
  S.t = b.dataset.lang === "sv" ? SV : EN;
  save("lang", S.t.code);
  // What was said stays as it was. A waiting question was asked in the other language and is dropped.
  for (const old of $("log").querySelectorAll(".chips")) old.remove();
  Object.assign(S.world, { wait: null, ask: null });
  S.steps = [];
  language();
});
$("display").addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  $("display").open = false;
  $("display").querySelector("summary").focus();
});
document.addEventListener("click", (e) => {
  if (!$("display").contains(e.target)) $("display").open = false;
  if (S.beep) wake();
});
$("ask").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("say").value;
  $("say").value = "";
  send(text);
});
$("mic").addEventListener("click", mic);
window.addEventListener("pagehide", () => {
  stopListening();
  hush();
});

const circle = (r, dash, cls) => svg("circle", { cx: 60, cy: 60, r, "stroke-dasharray": dash, class: cls });
$("ring").append(svg("svg", { viewBox: "0 0 120 120" }, circle(56, "2 5", "a"), circle(48, "70 14 30 12", "b"), circle(39, "18 6", "c"), circle(30, "110 20", "d"), svg("circle", { cx: 60, cy: 60, r: 17, class: "core" })));
look();
language();
line("jarvis", S.t.ui.welcome);
tick(true);
setInterval(tick, 1000);
root.dataset.ready = "true";
