// The page: state, clock, tabs, missions and the two views of the network.
import { $, h, svg } from "./dom.js?v=f20a57e8e7";
import { createFlat } from "./flat.js?v=f20a57e8e7";
import { MISSIONS, checkGoals, missionById } from "./missions.js?v=f20a57e8e7";
import { addNode, cleanName, connect, moveNode, nodeById, parseNet, patchLink, patchNode, removeLink, removeNode } from "./net.js?v=f20a57e8e7";
import { attackPanel, attackStatus, buildPanel, button, deviceLive, devicePanel, fill, firewallPanel, linkName, logPanel, packetPanel, resultText, reviewPanel, select } from "./panels.js?v=f20a57e8e7";
import { PRESETS, makePreset } from "./presets.js?v=f20a57e8e7";
import { newSim, restore, setAttack, tick } from "./sim.js?v=f20a57e8e7";
import { SOURCES } from "./sources.js?v=f20a57e8e7";
import { EN } from "./text-en.js?v=f20a57e8e7";
import { SV } from "./text-sv.js?v=f20a57e8e7";
import { probe } from "./trace.js?v=f20a57e8e7";

const NS = "sites.network-simulator.";
const TEXT = { sv: SV, en: EN };
const TABS = ["device", "firewall", "packet", "attack", "build", "review", "log"];
const root = document.documentElement;
const still = window.matchMedia("(prefers-reduced-motion: reduce)");

/* ---- Storage. The page works without it. ---- */
const load = (key) => {
  try {
    return localStorage.getItem(NS + key);
  } catch {
    return null;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(NS + key, value);
  } catch {
    // Private browsing or a full store: go on without saving.
  }
};
const oneOf = (value, list, other) => (list.includes(value) ? value : other);

/* ---- State ---- */
function format(t) {
  const int = new Intl.NumberFormat(t.locale, { maximumFractionDigits: 0 });
  const pct = new Intl.NumberFormat(t.locale, { style: "percent", maximumFractionDigits: 0 });
  return { int: (n) => int.format(n), share: (x) => pct.format(x >= 0.995 && x < 1 ? 0.99 : x), clock: (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` };
}
/** Preset names follow the language until the visitor renames a device. */
const localise = (net, from, to) => ({ ...net, nodes: net.nodes.map((n) => (n.name === from.names[net.preset]?.[n.id] ? { ...n, name: to.names[net.preset][n.id] } : n)) });

const lang = oneOf(load("lang"), ["sv", "en"], (navigator.language ?? "").toLowerCase().startsWith("sv") ? "sv" : "en");
const S = {
  t: TEXT[lang], f: format(TEXT[lang]),
  theme: oneOf(load("theme"), ["auto", "dark", "light"], "auto"),
  size: oneOf(load("size"), ["s", "m", "l"], "m"),
  view: oneOf(load("view"), ["3d", "flat"], "3d"),
  net: null, sim: newSim(), sel: "fw1", wall: "fw1", tab: "device",
  packet: { from: "", to: "", svc: "https" }, trace: null, tests: [],
  draft: { kind: "pc", role: "web", name: "", parent: "", a: "", b: "" },
  undo: [], running: false, speed: 1, mission: null, hold: 0, won: false, nftOpen: false, focus: null,
  done: (load("done") ?? "").split(",").filter((id) => missionById(id)),
};

let scene = null;
let flat = null;
let sceneFailed = false;
const views = () => [scene, flat].filter(Boolean);

const say = (text) => {
  $("status").textContent = text;
};

/* ---- Changing the network ---- */
function fixChoices() {
  const has = (id) => nodeById(S.net, id);
  const first = (...tests) => tests.map((f) => S.net.nodes.find(f)).find(Boolean)?.id;
  if (!has(S.sel)) S.sel = first((n) => n.kind === "firewall", () => true);
  if (!nodeById(S.net, S.wall)?.fw) S.wall = first((n) => n.fw) ?? "";
  if (!has(S.packet.from)) S.packet.from = first((n) => n.kind === "pc", (n) => n.kind === "visitor");
  if (!has(S.packet.to)) S.packet.to = first((n) => n.kind === "cloud");
  if (!has(S.draft.parent)) S.draft.parent = first((n) => n.kind === "switch", (n) => n.kind === "router", (n) => n.kind === "firewall", (n) => n.kind === "internet");
  if (!has(S.draft.a)) S.draft.a = first((n) => n.kind === "router", (n) => n.kind === "firewall", () => true);
  if (!has(S.draft.b)) S.draft.b = first((n) => n.kind === "firewall" && n.id !== S.draft.a, (n) => n.id !== S.draft.a, () => true);
}
function commit(net, { keepUndo = false, refit = false } = {}) {
  if (!keepUndo) {
    S.undo.push(S.net);
    if (S.undo.length > 40) S.undo.shift();
  }
  S.net = net;
  clearTrace();
  fixChoices();
  if (!S.mission) save("net", JSON.stringify(net));
  for (const v of views()) v.setNet(net, { refit });
  scene?.select(S.sel);
  flat?.select(S.sel);
  renderPanel();
  renderMission();
  renderLive();
}
/** Starts over with a network: nothing to undo, the clock at zero. */
function begin(net, { attacks = [], tab = S.tab, mission = null } = {}) {
  setRunning(false);
  Object.assign(S, { sim: newSim(), undo: [], tests: [], trace: null, mission, hold: 0, won: false, sel: "fw1", wall: "fw1", packet: { from: "", to: "", svc: "https" } });
  for (const a of attacks) setAttack(S.sim, a, true);
  S.tab = tab;
  commit(net, { keepUndo: true, refit: true });
  for (const v of views()) v.setStatus(viewStatus(), []);
  renderTabs();
  renderBar();
  writeUrl();
}
const preset = (id) => localise(makePreset(id), EN, S.t);

function writeUrl() {
  const query = S.mission ? `?m=${S.mission}` : "";
  history.replaceState(null, "", `${location.pathname}${query}${location.hash}`);
}

const act = {
  say,
  select(id) {
    if (!nodeById(S.net, id)) return;
    S.sel = id;
    if (nodeById(S.net, id).fw) S.wall = id;
    for (const v of views()) v.select(id);
    renderPanel();
    renderLive();
  },
  pick(id) {
    act.select(id);
    const kind = nodeById(S.net, id).kind;
    if (!["device", "build"].includes(S.tab) && !(S.tab === "firewall" && kind === "firewall")) setTab("device");
    say(nodeById(S.net, id).name);
  },
  wall(id) {
    S.wall = id;
    act.select(id);
  },
  node: (id, change) => commit(patchNode(S.net, id, change)),
  link: (id, change) => commit(patchLink(S.net, id, change)),
  net: (change) => commit({ ...S.net, ...change }),
  rename(id, text) {
    const name = cleanName(text);
    if (name) commit(patchNode(S.net, id, { name }));
    else renderPanel();
  },
  cost(id, input) {
    const n = Math.round(Number(input.value));
    if (input.value.trim() && Number.isFinite(n)) commit(patchLink(S.net, id, { cost: Math.max(1, Math.min(1000, n)) }));
    else renderPanel();
  },
  packet(change) {
    Object.assign(S.packet, change);
    clearTrace();
    renderPanel();
  },
  send() {
    const { from, to, svc } = S.packet;
    const dead = new Set(Object.keys(S.sim.hosts).filter((id) => S.sim.hosts[id].infected));
    const p = probe(S.net, { from, to, svc }, { dead });
    S.trace = { probe: p, from, to, net: S.net };
    S.tests.push({ from, to, svc, ok: p.ok, result: p.result });
    renderPanel();
    say(resultText(S.net, S.t, p, to));
    playTrace();
    renderMission();
    checkMission(false);
  },
  replay: () => playTrace(),
  attack(id, on) {
    setAttack(S.sim, id, on);
    if (on && !S.running) setRunning(true);
    renderPanel();
    renderLive();
  },
  calm() {
    const { log, logId, t } = S.sim;
    S.sim = Object.assign(newSim(), { log, logId, t });
    say(S.t.attack.off);
    pushStatus();
    renderPanel();
    renderLive();
  },
  restore(id) {
    const result = restore(S.net, S.sim, id);
    say(result === "noBackup" ? S.t.device.noBackup : fill(S.t.device.restored, { name: nodeById(S.net, id).name }));
    if (S.sim.last) {
      S.sim.last.infected = S.sim.last.infected.filter((x) => S.sim.hosts[x]?.infected);
      S.sim.last.broken = S.sim.last.broken.filter((x) => S.sim.hosts[x]?.broken);
    }
    pushStatus();
    renderLive();
    renderMission();
    if (!document.activeElement || document.activeElement === document.body) $("panel").focus({ preventScroll: true });
  },
  draft(change) {
    Object.assign(S.draft, change);
    renderPanel();
  },
  add() {
    const r = addNode(S.net, S.draft);
    if (r.error) return say(S.t.build.error[r.error]);
    const given = cleanName(S.draft.name);
    if (!given) r.net = patchNode(r.net, r.id, { name: freshName(r.net, S.draft.kind === "server" ? S.t.roles[S.draft.role] : S.t.kinds[S.draft.kind]) });
    S.draft.name = "";
    S.sel = r.id;
    commit(r.net);
    return say(fill(S.t.build.added, { name: nodeById(S.net, r.id).name }));
  },
  connect() {
    const r = connect(S.net, S.draft.a, S.draft.b);
    if (r.error) return say(S.t.build.error[r.error]);
    commit(r.net);
    return say(S.t.build.connected);
  },
  remove(id) {
    const r = removeNode(S.net, id);
    if (r.error) return;
    S.focus = "undo";
    commit(r.net);
    say(S.t.build.removed);
  },
  removeLink(id) {
    S.focus = "undo";
    commit(removeLink(S.net, id).net);
    say(S.t.build.removed);
  },
  nudge(id, dx, dz) {
    const n = nodeById(S.net, id);
    commit(moveNode(S.net, id, n.x + dx, n.z + dz));
  },
  undo() {
    const net = S.undo.pop();
    if (!net) return;
    commit(net, { keepUndo: true });
    say(S.t.build.undone);
  },
  load(id) {
    begin(preset(id));
    say(fill(S.t.build.loaded, { name: S.t.build.presets[id] }));
  },
  save() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(S.net, null, 2)], { type: "application/json" }));
    h("a", { href: url, download: "network.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  async open(input) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    let net = null;
    try {
      if (file.size < 500000) net = parseNet(JSON.parse(await file.text()));
    } catch {
      net = null;
    }
    if (!net) return say(S.t.build.badFile);
    begin(net);
    say(S.t.build.opened);
  },
  async copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      say(S.t.fw.copied);
    } catch {
      say(S.t.fw.copyFail);
    }
  },
};
function freshName(net, base) {
  for (let i = 1; ; i += 1) {
    const name = cleanName(i === 1 ? base : `${base} ${i}`);
    if (!net.nodes.some((n) => n.name === name)) return name;
  }
}

/* ---- Test packet on the map ---- */
let traceTimer = 0;
function clearTrace() {
  clearTimeout(traceTimer);
  S.trace = null;
  for (const v of views()) v.setTrace(null);
}
function playTrace() {
  clearTimeout(traceTimer);
  if (!S.trace) return;
  const { hops } = S.trace.probe;
  const show = (index) => {
    if (!S.trace) return;
    for (const v of views()) v.setTrace({ hops, index, start: S.trace.from });
    for (const li of document.querySelectorAll("#steps li")) li.classList.toggle("now", Number(li.dataset.hop) <= index);
    if (index < hops.length) traceTimer = setTimeout(show, 480, index + 1);
  };
  show(still.matches ? hops.length : 0);
}

/* ---- Clock ---- */
let timer = 0;
function setRunning(on) {
  S.running = on;
  clearInterval(timer);
  if (on) timer = setInterval(() => !document.hidden && second(), 1000 / S.speed);
  renderBar();
  pushStatus();
}
const viewStatus = () => ({ load: S.sim.last?.load, infected: S.sim.last?.infected, broken: S.sim.last?.broken, running: S.running, speed: S.speed });
function pushStatus() {
  if (S.net) for (const v of views()) v.setStatus(viewStatus(), S.sim.last?.flows ?? []);
}
function second() {
  tick(S.net, S.sim);
  pushStatus();
  checkMission(true);
  renderLive();
}

/* ---- Missions ---- */
const goalState = () => (S.mission ? checkGoals(missionById(S.mission), { net: S.net, sim: S.sim, last: S.sim.last, tests: S.tests }) : []);
function checkMission(ticked) {
  if (!S.mission || S.won) return;
  const m = missionById(S.mission);
  const all = goalState().every((g) => g.ok);
  if (ticked) S.hold = all ? S.hold + 1 : 0;
  if (all && S.hold >= m.hold) {
    S.won = true;
    if (!S.done.includes(m.id)) S.done.push(m.id);
    save("done", S.done.join(","));
    say(fill(S.t.mission.win, { text: S.t.mission.items[m.id].win }));
    renderMissions();
  }
  renderMission();
}
function startMission(id) {
  const m = missionById(id);
  begin(localise(m.make(), EN, S.t), { attacks: m.attacks, tab: m.tab, mission: id });
  $("mission").scrollIntoView({ block: "start" });
  $("mission-title").focus({ preventScroll: true });
}
function renderMission() {
  const box = $("mission");
  box.hidden = !S.mission;
  if (!S.mission) {
    delete box.dataset.sig;
    return box.replaceChildren();
  }
  const w = S.t.mission;
  const m = missionById(S.mission);
  const item = w.items[m.id];
  const goals = goalState();
  const sig = JSON.stringify([m.id, S.t.code, goals, S.won]);
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    const open = box.querySelector("details")?.open && box.dataset.id === m.id;
    box.dataset.id = m.id;
    const next = MISSIONS[MISSIONS.indexOf(m) + 1];
    keepFocus(box, () => box.replaceChildren(...[
      h("div", { class: "mission-text" }, h("h2", { id: "mission-title", tabindex: "-1" }, item.title), h("p", {}, item.brief),
        h("details", { open: open || false }, h("summary", { "data-k": "hint" }, w.hint), h("p", {}, item.hint))),
      h("div", { class: "mission-goals" }, h("h3", {}, w.goals), h("ul", { class: "goals" }, goals.map((g) => h("li", { class: g.ok ? "good" : "", "data-goal": g.id }, `${g.ok ? "✓" : "○"} ${item.goals[g.id]}`))),
        S.won ? h("p", { class: "win" }, fill(w.win, { text: item.win })) : m.hold > 0 && h("p", { class: "help", id: "hold" }),
        h("div", { class: "chips" }, S.won && next && button(w.next, "next", () => startMission(next.id), { class: "primary" }), button(w.restart, "restart", () => startMission(m.id)), button(w.quit, "quit", () => {
          begin(savedNet() ?? preset("company"), { tab: "device" });
          $("main").focus({ preventScroll: true });
        }))),
    ]));
  }
  const hold = $("hold");
  if (hold) hold.textContent = S.hold ? fill(w.hold, { a: S.hold, b: m.hold }) : S.running ? "" : w.needRun;
  return undefined;
}
function savedNet() {
  try {
    return parseNet(JSON.parse(load("net")));
  } catch {
    return null;
  }
}

/* ---- Drawing the page ---- */
/** Runs a redraw and gives focus back to the control with the same data-k. */
function keepFocus(box, draw) {
  const had = box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  draw();
  const want = S.focus ?? had;
  const to = want && box.querySelector(`[data-k="${CSS.escape(want)}"]`);
  if (to) {
    S.focus = null;
    to.focus({ preventScroll: true });
  } else if (had) (box.querySelector("[data-k]") ?? box).focus({ preventScroll: true });
}
const PANELS = { device: devicePanel, firewall: firewallPanel, packet: packetPanel, attack: attackPanel, build: buildPanel, review: reviewPanel, log: logPanel };
function renderPanel() {
  const panel = $("panel");
  panel.setAttribute("aria-labelledby", `tab-${S.tab}`);
  panel.dataset.tab = S.tab;
  keepFocus(panel, () => panel.replaceChildren(...PANELS[S.tab](S, act).flat().filter(Boolean)));
  S.focus = null;
  scene?.setEditable(S.tab === "build");
}
function setTab(id, focus = false) {
  S.tab = id;
  renderTabs();
  renderPanel();
  renderLive();
  if (focus) $(`tab-${id}`).focus();
}
function renderTabs() {
  if ($("tabs").childElementCount === 0) {
    $("tabs").append(...TABS.map((id) => h("button", { type: "button", role: "tab", id: `tab-${id}`, "aria-controls": "panel", onclick: () => setTab(id) })));
    $("tabs").addEventListener("keydown", (e) => {
      const i = TABS.indexOf(S.tab);
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      setTab(TABS[(to + TABS.length) % TABS.length], true);
    });
  }
  for (const id of TABS) {
    const b = $(`tab-${id}`);
    b.textContent = S.t.tabs[id];
    b.setAttribute("aria-selected", String(id === S.tab));
    b.tabIndex = id === S.tab ? 0 : -1;
  }
}
function renderBar() {
  const w = S.t.run;
  keepFocus($("bar"), () => $("bar").replaceChildren(
    button(S.running ? w.pause : w.play, "play", () => setRunning(!S.running), { class: "primary", id: "play" }),
    button(w.step, "step", () => { setRunning(false); second(); }),
    button(w.reset, "reset", () => (S.mission ? startMission(S.mission) : begin(S.net))),
    select(w.speed, "speed", [["1", "1×"], ["2", "2×"], ["5", "5×"]], String(S.speed), (v) => { S.speed = Number(v); setRunning(S.running); }),
  ));
}
function spark(history) {
  const [w, h2] = [180, 40];
  const pts = history.map((x, i) => `${((i / 179) * w).toFixed(1)},${(h2 - 2 - x.availability * (h2 - 4)).toFixed(1)}`).join(" ");
  return svg("svg", { viewBox: `0 0 ${w} ${h2}`, class: "spark", preserveAspectRatio: "none", "aria-hidden": "true" }, svg("line", { x1: 0, x2: w, y1: 2, y2: 2 }), svg("line", { x1: 0, x2: w, y1: h2 - 2, y2: h2 - 2 }), svg("polyline", { points: pts }));
}
/** Everything that follows the clock. Controls are left alone so that nobody loses their place. */
function renderLive() {
  const { t, f, sim } = S;
  const last = sim.last;
  const w = t.hud;
  const none = w.none;
  const sick = last ? new Set([...last.infected, ...last.broken]).size : 0;
  const cell = (id, name, value, bad, more) => h("div", { id: `hud-${id}`, class: bad ? "bad" : "" }, h("dt", {}, name), h("dd", {}, value, more));
  $("hud").replaceChildren(
    cell("clock", t.run.clock, f.clock(sim.t)),
    cell("availability", w.availability, last ? f.share(last.availability) : none, last && last.availability < 0.95),
    cell("ms", w.ms, last?.ms ? `${f.int(last.ms)}\u00a0ms` : none),
    cell("peak", w.peak, last?.peak.link ? f.share(last.peak.share) : none, last?.peak.share > 1, last?.peak.link && h("small", {}, linkName(S.net, last.peak.link))),
    cell("blocked", w.blocked, last?.hostile ? fill(w.of, { a: last.blocked, b: last.hostile }) : none),
    cell("trouble", w.trouble, last ? f.int(sick) : none, sick > 0),
    h("div", { class: "wide" }, h("dt", {}, w.history), h("dd", {}, sim.history.length > 1 ? spark(sim.history) : none)),
  );
  if (S.tab === "device") {
    const [sig, build] = deviceLive(S, act);
    const box = $("dev-live");
    if (box && box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      box.replaceChildren(...build().filter(Boolean));
    }
    for (const el of document.querySelectorAll("[data-load]")) {
      const l = S.net.links.find((x) => x.id === el.dataset.load);
      const works = l.up && nodeById(S.net, l.a).on && nodeById(S.net, l.b).on;
      el.textContent = !works ? t.device.down : fill(t.device.load, { share: f.share(last?.load[l.id] ?? 0) });
    }
  }
  if (S.tab === "attack") for (const el of document.querySelectorAll("[data-attack]")) el.textContent = attackStatus(S, el.dataset.attack);
  if (S.tab === "log" && $("panel").dataset.log !== `${sim.logId}|${t.code}`) {
    $("panel").dataset.log = `${sim.logId}|${t.code}`;
    renderPanel();
  }
}
function renderMissions() {
  const w = S.t.mission;
  keepFocus($("missions"), () => $("missions").replaceChildren(h("h2", {}, w.title), h("p", { class: "intro" }, w.intro), h("p", { class: "score" }, fill(w.count, { a: S.done.length, b: MISSIONS.length })),
    h("ol", { class: "cards" }, MISSIONS.map((m, i) => h("li", { class: "card" }, h("h3", {}, `${i + 1}. ${w.items[m.id].title}`), h("p", {}, w.items[m.id].brief), S.done.includes(m.id) && h("p", { class: "tag good" }, `✓ ${w.done}`), button(S.done.includes(m.id) ? w.restart : w.start, `m-${m.id}`, () => startMission(m.id), { "aria-label": `${S.done.includes(m.id) ? w.restart : w.start}: ${w.items[m.id].title}` }))))));
}
function renderLearn() {
  const w = S.t.learn;
  $("learn").replaceChildren(h("h2", {}, w.title), h("div", { class: "cards" }, w.cards.map(([title, text, m]) => h("article", { class: "card" }, h("h3", {}, title), h("p", {}, text), button(fill(w.try, { name: S.t.mission.items[m].title }), null, () => startMission(m), { class: "link" })))),
    h("h2", {}, w.limits), h("ul", { class: "bullets" }, w.limitList.map((x) => h("li", {}, x))), h("h2", {}, w.sources), h("ul", { class: "bullets" }, SOURCES.map((s) => h("li", {}, h("a", { href: s.url, rel: "noreferrer noopener" }, s.title)))));
}
function renderView() {
  const w = S.t.view;
  const is3d = S.view === "3d" && !sceneFailed;
  $("canvas").hidden = !is3d;
  $("labels").hidden = !is3d;
  $("flat").hidden = is3d;
  $("canvas").setAttribute("aria-label", w.canvas);
  const full = document.fullscreenElement === $("stage");
  const icon = (mark, k, label, run) => button(mark, k, run, { "aria-label": label, title: label });
  keepFocus($("view-tools"), () => $("view-tools").replaceChildren(...[
    h("div", { class: "seg" }, button(w.d3, "v3d", () => setView("3d"), { "aria-pressed": String(is3d), disabled: sceneFailed }), button(w.flat, "vflat", () => setView("flat"), { "aria-pressed": String(!is3d) })),
    is3d && h("div", { class: "seg" }, icon("+", "zin", w.zoomIn, () => scene.zoomBy(0.8)), icon("−", "zout", w.zoomOut, () => scene.zoomBy(1.25)), icon("↶", "tl", w.left, () => scene.turnBy(-0.3, 0)), icon("↷", "tr", w.right, () => scene.turnBy(0.3, 0)), icon("⊤", "top", w.top, () => scene.top()), icon("⌂", "home", w.reset, () => scene.reset())),
    document.fullscreenEnabled && button(full ? w.leaveFull : w.full, "full", () => (document.fullscreenElement ? document.exitFullscreen() : $("stage").requestFullscreen()).catch(() => {}), { class: "full" }),
  ].filter(Boolean)));
  $("view-help").textContent = sceneFailed ? w.no3d : is3d ? w.help : "";
  $("legend").replaceChildren(...["good", "answer", "bad", "busy", "full", "path"].filter((k) => is3d || !["good", "answer", "bad"].includes(k)).map((k) => h("li", {}, h("span", { class: `key ${k}` }), w.legend[k])));
}
function renderDisplay() {
  const w = S.t.display;
  const options = (o) => Object.entries(o);
  keepFocus($("display-body"), () => $("display-body").replaceChildren(
    select(w.theme, "theme", options(w.themes), S.theme, (v) => { S.theme = v; save("theme", v); applyLook(); }, { "data-set": "theme" }),
    select(w.size, "size", options(w.sizes), S.size, (v) => { S.size = v; save("size", v); applyLook(); }, { "data-set": "size" }),
  ));
}
function applyLook() {
  root.dataset.theme = S.theme;
  root.dataset.size = S.size;
  scene?.repaint();
}
const lookup = (path) => path.split(".").reduce((o, k) => o[k], S.t);
function renderAll() {
  root.lang = S.t.code;
  document.title = S.t.title;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = lookup(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", lookup(el.dataset.i18nLabel));
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === S.t.code));
  renderDisplay();
  renderView();
  renderBar();
  renderTabs();
  renderPanel();
  renderMission();
  renderMissions();
  renderLearn();
  renderLive();
}
function setLang(code) {
  const from = S.t;
  S.t = TEXT[code];
  S.f = format(S.t);
  save("lang", code);
  S.undo = S.undo.map((n) => localise(n, from, S.t));
  S.net = localise(S.net, from, S.t);
  if (S.trace) S.trace.net = localise(S.trace.net, from, S.t);
  if (!S.mission) save("net", JSON.stringify(S.net));
  for (const v of views()) v.setNet(S.net);
  say("");
  renderAll();
}

/* ---- Views ---- */
let dragged = null;
async function setView(view) {
  S.view = view;
  save("view", view);
  if (view === "3d" && !scene && !sceneFailed) await startScene();
  if ((view === "flat" || sceneFailed) && !flat) {
    flat = createFlat($("flat"), { onPick: act.pick });
    flat.setNet(S.net);
    flat.select(S.sel);
    flat.setStatus(viewStatus());
  }
  renderView();
}
async function startScene() {
  try {
    $("canvas").hidden = false;
    const { createScene } = await import("./scene.js?v=f20a57e8e7");
    scene = createScene($("canvas"), $("labels"), {
      onPick: act.pick,
      onMove(id, x, z, end) {
        if (end) {
          if (dragged) {
            S.undo.push(dragged);
            commit(S.net, { keepUndo: true });
          }
          dragged = null;
          return;
        }
        dragged ??= S.net;
        S.net = moveNode(S.net, id, x, z);
        scene.setNet(S.net);
      },
    });
    scene.setStill(still.matches);
    scene.setNet(S.net, { refit: true });
    scene.select(S.sel);
    scene.setStatus(viewStatus(), S.sim.last?.flows ?? []);
    scene.setEditable(S.tab === "build");
    $("canvas").addEventListener("webglcontextlost", () => {
      scene?.dispose();
      scene = null;
      sceneFailed = true;
      setView("flat");
    }, { once: true });
  } catch {
    // No WebGL, or the library did not load: the flat map takes over.
    scene = null;
    sceneFailed = true;
  }
}

/* ---- Start ---- */
for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => setLang(b.dataset.lang));
document.addEventListener("fullscreenchange", renderView);
still.addEventListener("change", () => scene?.setStill(still.matches));
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => S.theme === "auto" && scene?.repaint());
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("display").open) {
    $("display").open = false;
    $("display").querySelector("summary").focus();
  }
});

root.dataset.theme = S.theme;
root.dataset.size = S.size;
const query = new URLSearchParams(location.search);
const wanted = missionById(query.get("m"));
S.net = preset("company");
if (wanted) begin(localise(wanted.make(), EN, S.t), { attacks: wanted.attacks, tab: wanted.tab, mission: wanted.id });
else begin(PRESETS.includes(query.get("net")) ? preset(query.get("net")) : (savedNet() ?? preset("company")));
renderAll();
await setView(S.view);
root.dataset.ready = scene ? "3d" : "flat";
// For the tests: read-only looks at the state, and a way to move the clock without waiting.
window.__netsim = { net: () => S.net, sim: () => S.sim, run: (n) => { for (let i = 0; i < n; i += 1) second(); }, toPx: (id) => scene?.toPx(id) };
