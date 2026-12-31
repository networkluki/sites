// Four labs on one page. Each has its own state, picture and controls; the clock moves the one that is shown.
import { $, h } from "./dom.js?v=d10d2eb1d1";
import { FIXES, JOBS, makeRace, makeRing, manyRaces, moment, pages, plan, PLANS, randomJobs, REFS, SWAPS, TIMES } from "./model.js?v=d10d2eb1d1";
import { dice, makePainter } from "./paint.js?v=d10d2eb1d1";
import { drawCpu, drawLocks, drawMemory, drawRace } from "./scene.js?v=d10d2eb1d1";
import { calm, clockBar, fill, makeClock, makeShell, makeUi, put } from "./shell.js?v=d10d2eb1d1";
import { SOURCES } from "./sources.js?v=d10d2eb1d1";
import { EN } from "./text-en.js?v=d10d2eb1d1";
import { SV } from "./text-sv.js?v=d10d2eb1d1";

const LABS = ["cpu", "memory", "locks", "race"];
const PACE = { cpu: 2, memory: 1.2, locks: 1.8, race: 2 }; // steps per second
const G = {
  lab: "cpu", left: 0, seed: 3, random: dice(8),
  cpu: { set: "mixed", how: "fcfs", quantum: 2, swap: 0, time: 0, jobs: JOBS.mixed },
  memory: { set: "belady", how: "fifo", count: 3, step: -1 },
  locks: { n: 2, fix: "none", ring: makeRing() },
  race: { locked: false, race: makeRace(), log: [], many: null },
};
const shell = makeShell({ slug: "os-inside", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const result = () => plan(G.cpu.jobs, G.cpu.how, G.cpu.quantum, G.cpu.swap);
const memory = () => pages(REFS[G.memory.set], G.memory.count, G.memory.how);

// ---- Moving on ------------------------------------------------------------------------------------

const over = {
  cpu: () => G.cpu.time >= result().length,
  memory: () => G.memory.step >= REFS[G.memory.set].length - 1,
  locks: () => G.locks.ring.stuck().length > 0,
  race: () => G.race.race.over(),
};
function raceStep(i) {
  const e = G.race.race.step(i);
  if (e) G.race.log.push({ ...e, value: G.race.race.value, own: G.race.race.programs[i].own });
}
const forward = {
  cpu: () => { G.cpu.time += 1; },
  memory: () => { G.memory.step += 1; },
  locks: () => G.locks.ring.step(Math.floor(G.random() * G.locks.n)),
  race: () => {
    const free = [0, 1].filter((i) => !G.race.race.programs[i].over);
    raceStep(free[Math.floor(G.random() * free.length)]);
  },
};
function reset() {
  G.left = 0;
  if (G.lab === "cpu") G.cpu.time = 0;
  else if (G.lab === "memory") G.memory.step = -1;
  else if (G.lab === "locks") G.locks.ring = makeRing(G.locks.n, G.locks.fix);
  else Object.assign(G.race, { race: makeRace(G.race.locked), log: [] });
}
function step(dt) {
  G.left += dt * PACE[G.lab];
  while (G.left >= 1 && !over[G.lab]()) {
    G.left -= 1;
    forward[G.lab]();
  }
}
function draw() {
  if (!painter?.w) return;
  const t = S.t.scene;
  if (G.lab === "cpu") drawCpu(painter, { ...G.cpu, result: result(), time: G.cpu.time + (clock.playing && !over.cpu() ? Math.min(1, G.left) : 0) }, t.cpu);
  else if (G.lab === "memory") drawMemory(painter, { refs: REFS[G.memory.set], result: memory(), step: G.memory.step, how: G.memory.how }, t.memory);
  else if (G.lab === "locks") drawLocks(painter, G.locks, t.locks);
  else drawRace(painter, G.race, t.race);
}
const clock = makeClock({ step, draw, slow, done: () => over[G.lab]() });

// ---- In words -------------------------------------------------------------------------------------

const say = {
  cpu() {
    const w = S.t.say.cpu;
    const r = result();
    const { run, waiting } = moment(G.cpu.jobs, r, G.cpu.time);
    const name = (i) => G.cpu.jobs[i][0];
    if (over.cpu()) return fill(w.done, { wait: num(r.wait, 1), first: num(r.response, 1), worst: num(r.worst) });
    if (run === null) return w.idle;
    if (run < 0) return w.swap;
    return `${fill(w.run, { p: name(run) })} ${waiting.length ? fill(w.wait, { list: waiting.map(name).join(", ") }) : w.nobody}`;
  },
  memory() {
    const w = S.t.say.memory;
    const r = memory();
    const s = r.steps[G.memory.step];
    if (!s) return w.start;
    if (over.memory()) return fill(w.done, { n: num(r.faults), all: num(r.steps.length) });
    if (s.hit) return fill(w.hit, { p: s.page });
    return s.out === null ? fill(w.load, { p: s.page }) : `${fill(w.miss, { p: s.page, o: s.out })} ${w.why[G.memory.how]}`;
  },
  locks() {
    const w = S.t.say.locks;
    const { ring } = G.locks;
    if (ring.stuck().length) return fill(w.stuck, { list: ring.stuck().map((i) => "ABCDE"[i]).join(" → ") });
    if (!ring.last) return w.start;
    return fill(w[ring.last.what], { p: "ABCDE"[ring.last.i], l: (ring.last.lock ?? 0) + 1 });
  },
  race() {
    const w = S.t.say.race;
    const { race } = G.race;
    if (race.over()) return race.value === 2 * TIMES ? w.right : fill(w.wrong, { v: race.value, n: 2 * TIMES - race.value });
    return race.last ? fill(w[race.last.what], { p: "AB"[race.last.i], v: race.value, own: race.programs[race.last.i].own }) : w.start;
  },
};
const table = (id, head, rows, caption) => h("div", { class: "scroll", tabindex: "0", role: "region", "aria-label": caption }, h("table", { id }, h("caption", {}, caption), h("thead", {}, h("tr", {}, head.map((x) => h("th", { scope: "col" }, x)))), h("tbody", {}, rows.map(([mark, first, ...cells]) => h("tr", { class: mark ? "now" : "" }, h("th", { scope: "row" }, first), cells.map((c) => h("td", {}, c)))))));
const facts = {
  cpu() {
    const { t } = S;
    const { jobs, quantum, swap, how } = G.cpu;
    const all = PLANS.map((id) => [id, plan(jobs, id, quantum, swap)]);
    return [
      table("jobs", t.jobHead, result().rows.map((r) => [false, r.name, num(r.arrive), num(r.need), num(r.rank), num(r.wait)]), t.jobTitle),
      table("compare", t.planHead, all.map(([id, r]) => [id === how, t.plans[id], num(r.wait, 1), num(r.response, 1), num(r.worst), num(r.switches)]), t.planTitle),
    ];
  },
  memory() {
    const { t } = S;
    const counts = [2, 3, 4, 5, 6];
    return [table("compare", [t.swapWay, ...counts.map((n) => fill(t.places, { n }))], SWAPS.map((id) => [id === G.memory.how, t.swaps[id], ...counts.map((n) => num(pages(REFS[G.memory.set], n, id).faults))]), t.swapTitle), G.memory.set === "belady" ? h("p", { class: "help" }, t.beladyHelp) : null];
  },
  locks() {
    const { t } = S;
    return [table("compare", t.lockHead, G.locks.ring.programs.map((p, i) => [false, "ABCDE"[i], num(p.done), num(p.backed), G.locks.ring.wants(i).map((k) => k + 1).join(", ")]), t.lockTitle)];
  },
  race() {
    const { t } = S;
    const { log, many } = G.race;
    const top = Math.max(1, ...(many ?? []));
    return [
      h("div", {}, h("h3", {}, t.logTitle), log.length ? h("ol", { class: "log", id: "log", tabindex: "0", "aria-label": t.logTitle }, log.slice(-8).map((e) => h("li", { class: e.i ? "b" : "a" }, fill(t.log[e.what], { p: "AB"[e.i], v: e.value, own: e.own })))) : h("p", { class: "help" }, t.logEmpty)),
      many ? h("div", { id: "many" }, h("h3", {}, t.manyTitle), h("ul", { class: "bars" }, many.map((n, v) => (v < 2 ? null : h("li", {}, h("span", {}, fill(t.manyRow, { v })), bar(n / top), h("strong", {}, num(n))))).filter(Boolean)), h("p", { class: "help" }, t.manyHelp)) : null,
    ];
  },
};
function bar(x) {
  const el = h("span", { class: "bar-line", "aria-hidden": "true" });
  el.style.inlineSize = `${Math.max(0.5, x * 100)}%`;
  return h("span", { class: "bar-room" }, el);
}
let shown = "";
function slow() {
  const { t } = S;
  const text = say[G.lab]();
  put($("say"), text);
  $("say").className = `say ${(G.lab === "locks" && over.locks()) || (G.lab === "race" && over.race() && G.race.race.value !== 2 * TIMES) ? "bad" : ""}`;
  $("canvas").setAttribute("aria-label", `${t.labs[G.lab][0]}. ${text}`);
  put($("lab-text"), t.labs[G.lab][1]);
  for (const el of document.querySelectorAll("[data-lab]")) el.hidden = el.dataset.lab !== G.lab;
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  // The tables are built again only when something in them changed, so that a selection in them can stay.
  const key = JSON.stringify([t.code, G.lab, { ...G.cpu, time: 0 }, { ...G.memory, step: 0 }, G.locks.ring.programs, G.locks.ring.fix, G.race.log.length, G.race.many]);
  if (key !== shown) {
    $("facts").replaceChildren(...facts[G.lab]().filter(Boolean));
    shown = key;
  }
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Building the page ----------------------------------------------------------------------------

function build(t) {
  ui.clear();
  shown = "";
  /** A setting that starts its lab over. */
  const again = (run) => (v) => {
    run(v);
    reset();
  };
  const one = (lab, i) => () => {
    clock.set(false);
    if (lab === "locks") G.locks.ring.step(i);
    else raceStep(i);
    shell.announce(say[lab]());
  };
  const group = (lab, ...els) => h("div", { class: "group", "data-lab": lab }, els);
  const names = (list, words) => Object.fromEntries(list.map((id) => [id, words[id]]));
  const about = (get) => {
    const p = h("p", { class: "help" });
    ui.also(() => put(p, get()));
    return p;
  };
  const bar_ = clockBar(t, clock, {
    play: () => {
      if (!clock.playing && over[G.lab]()) reset();
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      reset();
      refresh();
    }, speeds: [0.5, 1, 2, 4],
  });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.labsTitle), ui.choice("lab", t.labsTitle, Object.fromEntries(LABS.map((id) => [id, t.labs[id][0]])), () => G.lab, (v) => {
      G.lab = v;
      G.left = 0;
      shell.save("lab", v);
      if (over[v]()) reset();
    }), h("p", { id: "lab-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" }, h("canvas", { id: "canvas", role: "img", "aria-label": t.title }), bar_,
        ui.button("next", t.next, () => {
          clock.set(false);
          if (!over[G.lab]()) forward[G.lab]();
        }, { off: () => over[G.lab]() }),
        h("p", { class: "say", id: "say" })),
      h("section", { class: "card side" }, h("h2", {}, t.toolsTitle),
        group("cpu",
          ui.choice("jobs", t.jobs, { ...t.jobSets, random: t.random }, () => G.cpu.set, again((v) => {
            G.cpu.set = v;
            if (v === "random") G.seed += 1;
            G.cpu.jobs = v === "random" ? randomJobs(G.seed) : JOBS[v];
          })),
          ui.choice("plan", t.plan, names(PLANS, t.plans), () => G.cpu.how, again((v) => { G.cpu.how = v; })),
          about(() => t.planHelp[G.cpu.how]),
          ui.slider("quantum", t.quantum, { min: 1, max: 6, step: 1, value: () => G.cpu.quantum, text: (v) => num(v), set: again((v) => { G.cpu.quantum = v; }), off: () => G.cpu.how !== "rr" }),
          ui.slider("swap", t.swap, { min: 0, max: 2, step: 1, value: () => G.cpu.swap, text: (v) => (v ? num(v) : t.free), set: again((v) => { G.cpu.swap = v; }) })),
        group("memory",
          ui.choice("refs", t.refs, t.refSets, () => G.memory.set, again((v) => { G.memory.set = v; })),
          ui.choice("evict", t.evict, names(SWAPS, t.swaps), () => G.memory.how, again((v) => { G.memory.how = v; })),
          about(() => t.swapHelp[G.memory.how]),
          ui.slider("frames", t.frames, { min: 2, max: 6, step: 1, value: () => G.memory.count, text: (v) => num(v), set: again((v) => { G.memory.count = v; }) })),
        group("locks",
          ui.slider("programs", t.programs, { min: 2, max: 5, step: 1, value: () => G.locks.n, text: (v) => num(v), set: again((v) => { G.locks.n = v; }) }),
          ui.choice("fix", t.fix, names(FIXES, t.fixes), () => G.locks.fix, again((v) => { G.locks.fix = v; })),
          about(() => t.fixHelp[G.locks.fix]),
          h("div", { class: "see" }, h("h3", {}, t.yourTurn), h("div", { class: "seg" }, [0, 1, 2, 3, 4].map((i) => {
            const b = ui.button(`step-${i}`, fill(t.stepOne, { p: "ABCDE"[i] }), one("locks", i), { off: () => over.locks() });
            ui.also(() => { b.hidden = i >= G.locks.n; });
            return b;
          })), h("p", { class: "help" }, t.lockTry))),
        group("race",
          ui.check("locked", t.locked, () => G.race.locked, again((v) => {
            G.race.locked = v;
            G.race.many = null;
          })), h("p", { class: "help" }, t.lockedHelp),
          h("div", { class: "see" }, h("h3", {}, t.yourTurn), h("div", { class: "seg" }, [0, 1].map((i) => ui.button(`race-${i}`, fill(t.stepOne, { p: "AB"[i] }), one("race", i), { off: () => G.race.race.programs[i].over }))), h("p", { class: "help" }, t.raceTry)),
          ui.button("many", t.many, () => { G.race.many = manyRaces(1000, G.race.locked); })))),
    h("section", { class: "card facts", id: "facts", "aria-label": t.factsTitle }),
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
const wanted = [new URLSearchParams(location.search).get("lab"), shell.load("lab")].find((v) => LABS.includes(v));
G.lab = wanted ?? "cpu";
shell.start();
document.fonts.ready.then(draw);
if (!calm.matches) clock.set(true);
refresh();
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ lab: G.lab, time: G.cpu.time, step: G.memory.step, jobs: G.cpu.jobs, locks: G.locks.ring.locks, stuck: G.locks.ring.stuck(), value: G.race.race.value, over: over[G.lab]() }),
};
