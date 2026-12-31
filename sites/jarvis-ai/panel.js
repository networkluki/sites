// The card with tabs: the pretend house, what is remembered, routines, events and the log.
import { $, h, svg } from "./dom.js?v=ec0497fc50";
import { HEAT, newWorld, remembering, ROOMS, watts } from "./house.js?v=ec0497fc50";

const TABS = ["house", "memory", "routines", "events", "log"];
export const left = (x) => Math.max(0, Math.ceil((x.end - Date.now()) / 1000));
const clock = (n) => [...(n >= 3600 ? [Math.floor(n / 3600)] : []), Math.floor(n / 60) % 60, n % 60].map((v, i) => (i ? String(v).padStart(2, "0") : v)).join(":");
const put = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};

/**
 * app: { S, fill, span, at, sync, send, event }. S is the state of the page; send and event give the result of what was said or done.
 * Returns { build, show, refresh }: rebuild in the chosen language, choose a tab, bring everything up to date.
 */
export function makePanel({ S, fill, span, at, sync, send, event }) {
  let syncs = [];
  let chosen = "house";
  const w = () => S.world;
  const ui = () => S.t.ui;
  const button = (attrs, ...rest) => h("button", { type: "button", ...attrs }, ...rest);
  const change = (f) => {
    remembering(w(), () => f(w().home));
    sync();
  };

  /** A list of things with a button to remove each one; it is only rebuilt when it has changed. */
  function things(title, none, id, items, remove, text) {
    const list = h("ul", { class: "things", id });
    const empty = h("p", { class: "help" }, none);
    const heading = h("h3", { tabindex: "-1" }, title);
    let before = "";
    syncs.push(() => {
      const all = items();
      const now = JSON.stringify(all);
      if (now !== before) {
        const place = [...list.querySelectorAll("button")].indexOf(document.activeElement);
        before = now;
        list.replaceChildren(...all.map((x) => h("li", {}, h("span", { class: x.done ? "done" : "" }), button({ "aria-label": fill(id === "timers" ? ui().stopTimer : ui().remove, { text: x.label || x.say || x.key || x.text || span(x.seconds) }), onclick: () => {
          remove(x);
          sync();
        } }, "×"))));
        if (place >= 0) (list.querySelectorAll("button")[Math.min(place, all.length - 1)] ?? heading).focus();
      }
      [...list.children].forEach((li, i) => put(li.firstChild, text(all[i])));
      empty.hidden = all.length > 0;
      list.hidden = all.length === 0;
    });
    return h("div", { class: "group" }, heading, empty, list);
  }
  const without = (key) => (x) => { w()[key] = w()[key].filter((y) => y !== x); };

  /** A cut through the house. The buttons below say the same thing in words, so it is hidden from screen readers. */
  function drawing() {
    const at2 = { bedroom: [40, 62], office: [160, 62], kitchen: [40, 132], living: [160, 132] };
    const el = svg("svg", { viewBox: "0 0 320 210", class: "plan", "aria-hidden": "true" },
      svg("path", { d: "M22 64 160 10 298 64Z", class: "roof" }), svg("circle", { cx: 160, cy: 40, r: 7, class: "siren" }),
      ...ROOMS.flatMap((r) => {
        const [x, y] = at2[r];
        const label = svg("text", { x: x + 60, y: y + 64, "text-anchor": "middle" });
        label.textContent = S.t.names.rooms[r];
        return [svg("rect", { x, y, width: 120, height: 70, class: "wall" }), svg("rect", { x, y, width: 120, height: 50, class: "glow", "data-room": r }), svg("path", { d: `M${x + 60} ${y}v8m-8 8 4-8h8l4 8z`, class: "lamp" }), svg("rect", { x: x + 1, y: y + 50, width: 118, height: 19, class: "floor" }), label];
      }),
      svg("rect", { x: 280, y: 152, width: 14, height: 50, class: "door" }), svg("path", { d: "M8 202H312", class: "ground" }));
    syncs.push(() => {
      const { home } = w();
      for (const glow of el.querySelectorAll(".glow")) glow.setAttribute("fill-opacity", String(home.lights[glow.dataset.room] ? 0.25 + home.dim[glow.dataset.room] / 134 : 0));
      el.querySelector(".siren").classList.toggle("on", home.alarm);
      el.querySelector(".door").classList.toggle("open", !home.locked);
    });
    return el;
  }
  function house() {
    const { names } = S.t;
    const x = ui();
    const tile = (key, label, on, words, flip) => {
      const state = h("small", {});
      const el = button({ class: "tile", "data-k": key, onclick: () => change(flip) }, h("span", {}, label), state);
      syncs.push(() => {
        el.setAttribute("aria-pressed", String(on()));
        put(state, words()[on() ? 0 : 1]);
      });
      return el;
    };
    const heat = h("output", { id: "heat" });
    const power = h("p", { class: "help", id: "power" });
    const watch = h("p", { id: "watch" });
    syncs.push(() => {
      put(heat, fill(x.degrees, { n: w().home.heat }));
      put(power, fill(x.power, { n: watts(w()).toLocaleString(S.t.locale) }));
      watch.hidden = w().watch === null;
      put(watch, w().watch === null ? "" : `${x.watch}: ${clock(Math.floor((Date.now() - w().watch) / 1000))}`);
    });
    const step = (key, label, by, sign) => {
      const el = button({ "data-k": key, "aria-label": label, onclick: () => {
        const to = w().home.heat + by;
        if (to >= HEAT.least && to <= HEAT.most) change((home) => { home.heat = to; });
      } }, sign);
      syncs.push(() => el.setAttribute("aria-disabled", String(w().home.heat === (by < 0 ? HEAT.least : HEAT.most))));
      return el;
    };
    const servers = Object.keys(w().servers).map((id) => {
      const state = h("dd", {});
      const row = h("div", { "data-server": id }, h("dt", {}, names.servers[id]), state);
      syncs.push(() => {
        const now = w().servers[id].state;
        row.className = now;
        put(state, `${now === "ok" ? "✓" : "!"} ${names.states[now]}`);
      });
      return row;
    });
    return [
      h("p", { class: "help" }, x.houseHelp), drawing(),
      h("div", { class: "tiles" },
        ROOMS.map((r) => tile(r, names.rooms[r], () => w().home.lights[r], () => [w().home.dim[r] < 100 ? fill(x.dimmed, { n: w().home.dim[r] }) : x.on, x.off], (home) => {
          home.lights[r] = !home.lights[r];
          home.dim[r] = 100;
        })),
        tile("door", x.door, () => w().home.locked, () => [x.locked, x.unlocked], (home) => { home.locked = !home.locked; }),
        tile("alarm", x.alarm, () => w().home.alarm, () => [x.on, x.off], (home) => { home.alarm = !home.alarm; })),
      h("div", { class: "row", role: "group", "aria-label": x.heat }, h("span", { class: "name" }, x.heat), h("span", { class: "stepper" }, step("colder", x.colder, -1, "−"), heat, step("warmer", x.warmer, 1, "+"))),
      power, watch,
      things(x.timers, x.noTimers, "timers", () => w().timers, without("timers"), (t) => `${clock(left(t))}${t.label ? ` · ${t.label}` : ""}`),
      h("div", { class: "group" }, h("h3", {}, x.servers), h("dl", { class: "servers" }, servers)),
    ];
  }
  const memory = () => [
    h("p", { class: "help" }, ui().memoryHelp),
    things(ui().myName, ui().noName, "my-name", () => (w().name ? [{ text: w().name }] : []), () => { w().name = ""; }, (x) => x.text),
    things(ui().facts, ui().noFacts, "facts", () => w().facts, without("facts"), (x) => `${x.key}: ${x.value}`),
    things(ui().list, ui().noList, "notes", () => w().notes, without("notes"), (x) => x.text),
  ];
  function routines() {
    const x = ui();
    // The conversation tells the same thing, but it may be out of sight, so the answer is shown here too.
    const reply = h("p", { class: "help", id: "taught" });
    const input = (id, label, most, holder) => h("div", { class: "field" }, h("label", { for: id }, label), h("input", { type: "text", id, maxlength: String(most), autocomplete: "off", required: true, placeholder: holder }));
    const form = h("form", { class: "teach", onsubmit: (e) => {
      e.preventDefault();
      const [say, then] = ["teach-say", "teach-then"].map((id) => $(id).value.trim());
      if (!say || !then) return;
      put(reply, send(fill(x.teachAs, { say, then })).text);
      if (w().routines.some((r) => r.text === then)) form.reset();
    } }, input("teach-say", x.say, 40, x.sayHolder), input("teach-then", x.then, 120, x.thenHolder), h("button", { type: "submit", class: "primary" }, x.teach), reply);
    return [
      h("p", { class: "help" }, x.routinesHelp), form,
      things(x.routines, x.noRoutines, "routines", () => w().routines, without("routines"), (r) => `”${r.say}” → ${r.text}`),
      things(x.jobs, x.noJobs, "jobs", () => w().jobs, without("jobs"), (j) => `${at(j.at)} · ${j.text}`),
    ];
  }
  function events() {
    const reply = h("p", { class: "help", id: "happened" });
    return [h("p", { class: "help" }, ui().eventsHelp), h("div", { class: "events" }, Object.entries(S.t.events).map(([id, [name]]) => button({ "data-event": id, onclick: () => put(reply, event(id).text) }, name))), reply];
  }
  function log() {
    const list = h("ol", { class: "acts", id: "acts", tabindex: "0", "aria-label": ui().tabs.log });
    const empty = h("p", { class: "help" }, ui().noLog);
    let before = null;
    syncs.push(() => {
      if (w().log === before) return;
      before = w().log;
      empty.hidden = before.length > 0;
      list.hidden = before.length === 0;
      list.replaceChildren(...before.map((x) => h("li", {}, h("strong", {}, `${at(x.at)} ${x.what}`), h("code", {}, x.code), h("span", { class: "help" }, x.why))));
    });
    return [h("p", { class: "help" }, ui().logHelp), empty, list];
  }

  function show(tab) {
    chosen = tab;
    for (const id of TABS) {
      const on = id === tab;
      $(`tab-${id}`).setAttribute("aria-selected", String(on));
      $(`tab-${id}`).tabIndex = on ? 0 : -1;
      $(`panel-${id}`).hidden = !on;
    }
  }
  const refresh = () => syncs.forEach((f) => f());
  function build() {
    const x = ui();
    syncs = [];
    const bodies = { house, memory, routines, events, log };
    const done = h("p", { class: "help", role: "status" });
    $("house").replaceChildren(
      h("h2", { id: "panel-title" }, x.panels),
      h("div", { class: "seg", role: "tablist", "aria-labelledby": "panel-title", onkeydown: (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        const to = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : step && (TABS.indexOf(chosen) + step + TABS.length) % TABS.length;
        if (to === undefined) return;
        e.preventDefault();
        show(TABS[to]);
        $(`tab-${TABS[to]}`).focus();
      } }, TABS.map((id) => button({ role: "tab", id: `tab-${id}`, "aria-controls": `panel-${id}`, onclick: () => show(id) }, x.tabs[id]))),
      ...TABS.map((id) => h("div", { class: "panel", role: "tabpanel", id: `panel-${id}`, "aria-labelledby": `tab-${id}` }, bodies[id]())),
      button({ class: "next", "data-k": "reset", onclick: () => {
        S.world = newWorld();
        S.steps = [];
        sync();
        put(done, x.resetDone);
      } }, x.reset), done,
    );
    show(chosen);
  }
  return { build, show, refresh };
}
