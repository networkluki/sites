// The page itself: the conversation, the pretend house, the trace, timers, voice, language and appearance.
import { handle, notice, runJob } from "./brain.js?v=ec0497fc50";
import { FIRST, plan } from "./builder.js?v=ec0497fc50";
import { $, ext, h, svg } from "./dom.js?v=ec0497fc50";
import { makePanel } from "./panel.js?v=ec0497fc50";
import { SOURCES } from "./sources.js?v=ec0497fc50";
import { beep, canListen, canSpeak, hush, listen, listenAlways, speak, stopAlways, stopListening, wake } from "./speech.js?v=ec0497fc50";
import { EN } from "./text-en.js?v=ec0497fc50";
import { SV } from "./text-sv.js?v=ec0497fc50";
import { pack, unpack } from "./world.js?v=ec0497fc50";

const NS = "sites.jarvis-ai.";
const MOST_LINES = 60;
const MOST_LATE = 120000; // ms: what was planned is not done later than this
const RATES = ["0.8", "1", "1.3"];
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
  rate: oneOf(load("rate"), RATES, "1"), always: false, said: [], back: 0,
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
const at = (ms) => new Intl.DateTimeFormat(S.t.locale, { hour: "2-digit", minute: "2-digit" }).format(ms);
const context = () => ({ fill, at, pick: (list) => list[Math.floor(Math.random() * list.length)], t: S.t, lang: S.t.code, locale: S.t.locale, now: new Date(), random: Math.random, say, span, name: (group, id) => S.t.names[group][id], word: (id) => S.t.words[id] });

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
/** Old questions can no longer be answered. */
const dropQuestions = () => $("log").querySelectorAll(".chips").forEach((x) => x.remove());
const rested = () => (S.always ? "waiting" : "idle");
function answer(text, buttons, secret = false) {
  line("jarvis", text, buttons);
  clearTimeout(calmDown);
  const rest = () => S.mood === "speaking" && mood(rested());
  mood("speaking");
  if (S.aloud && !secret) speak(text, S.t.locale, rest, Number(S.rate));
  else calmDown = setTimeout(rest, 1400);
}
/** Shows a result from the brain: the answer, the steps and the tab it concerns. */
function tell(result) {
  S.steps = result.steps;
  answer(result.text, result.buttons, result.secret);
  if (result.show && !$("house").contains(document.activeElement)) panel.show(result.show);
  sync();
  return result;
}
/** Everything the person says goes through here, written, spoken or pressed. */
function send(raw) {
  if (!raw.trim()) return null;
  dropQuestions();
  line("you", raw.trim());
  S.said = [...S.said.filter((x) => x !== raw.trim()), raw.trim()].slice(-30);
  S.back = 0;
  return tell(handle(S.world, raw, context()));
}
/** Tries a sentence from further down the page, and goes up to the conversation. */
function tryIt(command) {
  $("log").focus({ preventScroll: true });
  $("talk-title").scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" });
  send(command);
}
function trace() {
  const { names } = S.t.trace;
  $("trace").replaceChildren(...Object.keys(names).flatMap((kind) => {
    const found = S.steps.filter(([k]) => k === kind);
    if (kind === "plan" && !found.length) return [];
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
      if (S.mood === "listening") mood(rested());
    },
  });
}
const note = (text) => put($("mic-note"), text);
function mic() {
  if (S.mood === "listening") return stopListening();
  note("");
  if (S.micOk) return hear();
  return consent(false);
}
/** Asks before the microphone is used. Listening all the time is asked about every time. */
function consent(always) {
  $("consent").dataset.always = String(always);
  $("consent-more").hidden = !always;
  $("consent").hidden = false;
  $("consent").querySelector("button").focus();
}
function setAlways(on) {
  S.always = on;
  $("mic").hidden = on || !canListen;
  document.querySelector('[data-k="wake"]').checked = on;
  if (on) {
    hush();
    listenAlways(S.t.locale, { text: send, stopped: (code) => {
      setAlways(false);
      note(S.t.ui.micErrors[code] ?? S.t.ui.wakeStopped);
    } });
  } else stopAlways();
  if (S.mood !== "speaking") mood(rested());
}
function extra() {
  const { ui } = S.t;
  const close = () => {
    $("consent").hidden = true;
    ($("consent").dataset.always === "true" ? document.querySelector('[data-k="wake"]') : $("mic")).focus();
  };
  const check = (key, label, on, set) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: on, "data-k": key, onchange: (e) => set(e.target.checked) }), label);
  put($("mic"), ui[S.mood === "listening" ? "micStop" : "mic"]);
  $("mic").hidden = !canListen || S.always;
  $("say").placeholder = ui.placeholder;
  $("talk-extra").replaceChildren(
    h("div", { class: "notice", id: "consent", hidden: true }, h("p", {}, ui.consent), h("p", { id: "consent-more", hidden: true }, ui.wakeHelp), h("div", { class: "seg" },
      h("button", { type: "button", class: "primary", "data-k": "mic-yes", onclick: () => {
        S.micOk = true;
        save("mic", "yes");
        close();
        note("");
        if ($("consent").dataset.always === "true") setAlways(true);
        else hear();
      } }, ui.consentYes),
      h("button", { type: "button", "data-k": "mic-no", onclick: close }, ui.consentNo))),
    h("p", { class: "help", id: "mic-note", role: "status" }, canListen ? "" : ui.noMic),
    h("div", { class: "checks" },
      canSpeak && check("aloud", ui.speak, S.aloud, (on) => {
        S.aloud = on;
        if (!on) hush();
      }),
      canListen && check("wake", ui.wake, S.always, (on) => {
        if (!on) return setAlways(false);
        document.querySelector('[data-k="wake"]').checked = false; // not until the person has agreed
        return consent(true);
      }),
      check("beep", ui.beep, S.beep, (on) => {
        S.beep = on;
        save("beep", on ? "yes" : "no");
      })),
  );
}

// ---- What the assistant runs and may do ---------------------------------------------------------

const panel = makePanel({ S, fill, span, at, sync, send, event: (id) => {
  dropQuestions();
  return tell(notice(S.world, id, context()));
} });
let syncLevel = () => {};
/** Brings everything that shows the world up to date, and saves it. */
function sync() {
  panel.refresh();
  syncLevel();
  trace();
  save("world", pack(S.world));
}
function level() {
  const { ui } = S.t;
  const help = h("p", { class: "help", role: "status" });
  const options = ui.levels.map((name, i) => h("button", { type: "button", "data-k": `level-${i}`, onclick: () => {
    S.world.level = i;
    S.world.wait = null; // a question asked under the old rule no longer counts
    dropQuestions();
    sync();
  } }, name));
  const pick = (key, label, names, value, set) => h("label", { class: "field" }, h("span", { class: "name" }, label), h("select", { "data-set": key, onchange: (e) => set(e.target.value) }, names.map(([id, name]) => h("option", { value: id, selected: id === value }, name))));
  const style = pick("style", ui.style, Object.entries(ui.styles), S.world.style, (id) => {
    S.world.style = id;
    sync();
  });
  syncLevel = () => {
    options.forEach((b, i) => b.setAttribute("aria-pressed", String(i === S.world.level)));
    put(help, ui.levelHelp[S.world.level]);
    style.querySelector("select").value = S.world.style;
  };
  $("level").replaceChildren(
    h("div", { class: "group", role: "group", "aria-labelledby": "level-title" }, h("h3", { id: "level-title" }, ui.level), h("div", { class: "seg" }, options), help),
    h("div", { class: "pair" }, style, canSpeak && pick("rate", ui.rate, RATES.map((id) => [id, ui.rates[id]]), S.rate, (id) => {
      S.rate = id;
      save("rate", id);
    })),
  );
}

/** Runs once a second: shows what is left, announces timers that have ended and does what was planned. */
function tick(first = false) {
  const w = S.world;
  const now = Date.now();
  const over = w.timers.filter((x) => x.end <= now);
  if (over.length) {
    w.timers = w.timers.filter((x) => !over.includes(x));
    for (const x of over) answer(first === true ? say("ringLate", { label: x.label || span(x.seconds) }) : say(x.label ? "ringLabel" : "ring", x));
  }
  const due = w.jobs.filter((x) => x.at <= now);
  if (due.length) {
    w.jobs = w.jobs.filter((x) => !due.includes(x));
    for (const x of due) {
      if (now - x.at > MOST_LATE) answer(say("jobMissed", { text: x.text }));
      else tell(runJob(w, x, context()));
    }
  }
  if ((over.length || due.length) && S.beep) beep();
  if (over.length || due.length) sync();
  else panel.refresh();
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
const tryButton = (command, text = command) => h("button", { type: "button", "data-try": command, onclick: () => tryIt(command) }, text);
function finder() {
  const { finder: x, commands } = S.t;
  const count = h("p", { class: "help", id: "found", role: "status" });
  const groups = commands.map(([title, list], i) => h("details", { class: "fold", open: i === 0 }, h("summary", {}, h("h3", {}, title)), h("div", { class: "chips" }, list.map((c) => tryButton(c)))));
  const show = (e) => {
    const word = (e?.target.value ?? "").trim().toLowerCase();
    for (const [i, g] of groups.entries()) {
      const whole = g.firstChild.textContent.toLowerCase().includes(word);
      for (const b of g.querySelectorAll("button")) b.hidden = !whole && !b.textContent.toLowerCase().includes(word);
      g.hidden = !g.querySelector("button:not([hidden])");
      if (e) g.open = word ? !g.hidden : i === 0; // a search opens what it finds
    }
    const all = groups.flatMap((g) => [...g.querySelectorAll("button")]);
    const n = all.filter((b) => !b.hidden).length;
    put(count, n ? fill(x.count, { n, all: all.length }) : x.none);
  };
  show();
  return block("finder", x.title, h("p", {}, x.intro), h("div", { class: "field find" }, h("label", { for: "find" }, x.search), h("input", { type: "text", id: "find", autocomplete: "off", oninput: show })), count, h("div", { class: "found" }, groups));
}
function ladder() {
  const x = S.t.ladder;
  return block("ladder", x.title, h("p", {}, x.intro), h("ol", { class: "cards" }, x.items.map(([name, text, command]) => h("li", { class: "card" }, h("h3", {}, name), h("p", {}, text), tryButton(command, `${S.t.ui.try}: ${command}`)))));
}
function can() {
  const { can: x } = S.t;
  return block("can", x.title, h("p", {}, x.intro), h("div", { class: "cards" }, x.groups.map(([title, items]) => h("div", { class: "card" }, h("h3", {}, title), h("ul", { class: "can" }, items.map(([mark, text, command]) => h("li", {}, h("p", {}, text), h("p", { class: `mark ${mark}` }, x.marks[mark]), command && tryButton(command, `${S.t.ui.try}: ${command}`))))))));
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
    finder(), ladder(), can(), use(),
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
  panel.build();
  level();
  more();
  mood(S.mood);
  sync();
}
for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => {
  if (b.dataset.lang === S.t.code) return;
  stopListening();
  if (S.always) setAlways(false); // it was listening for the other language
  hush();
  S.t = b.dataset.lang === "sv" ? SV : EN;
  save("lang", S.t.code);
  // What was said stays as it was. A waiting question was asked in the other language and is dropped.
  dropQuestions();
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
/** Arrow up and down go through what has been said, like in a terminal. */
$("say").addEventListener("keydown", (e) => {
  const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
  if (!step || !S.said.length) return;
  e.preventDefault();
  S.back = Math.min(S.said.length, Math.max(0, S.back + step));
  e.target.value = S.back ? S.said.at(-S.back) : "";
});
$("mic").addEventListener("click", mic);
window.addEventListener("pagehide", () => {
  stopListening();
  stopAlways();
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
