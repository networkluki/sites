// The base on Mars: stores, crew, parts, choices and the result.
import { $, h } from "./dom.js?v=af8c828c98";
import { assign, build as order, BUILDS, cancel, choose, CHOICES, CREW, energy, idle, JOBS, lasts, LENGTH, newBase, over, PARTS, result, SCIENCE, STARTS, step, sunlight, USERS, working } from "./model.js?v=af8c828c98";
import { makePainter } from "./paint.js?v=af8c828c98";
import { drawBase } from "./scene.js?v=af8c828c98";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=af8c828c98";
import { SOURCES } from "./sources.js?v=af8c828c98";
import { EN } from "./text-en.js?v=af8c828c98";
import { SV } from "./text-sv.js?v=af8c828c98";

const G = { base: newBase(), time: 0, best: {}, resume: false, told: "", stories: 0 };
const shell = makeShell({ slug: "mars-colony", SV, EN, SOURCES, build });
const { S } = shell;
G.best = readBest();
let painter = null;
let hud = null;

function readBest() {
  try {
    const saved = JSON.parse(shell.load("best") ?? "{}");
    return Object.fromEntries(Object.keys(STARTS).filter((id) => Number.isInteger(saved?.[id]) && saved[id] >= 0 && saved[id] <= 3).map((id) => [id, saved[id]]));
  } catch {
    return {};
  }
}
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const percent = (x) => `${num(x * 100)} %`;

// ---- The state in words ---------------------------------------------------------------------------

const line = (e) => fill(S.t.log[e.id], { ...e.values, part: S.t.parts[e.values.part]?.[0] ?? "", cargo: S.t.cargo[e.values.cargo] ?? "", why: S.t.why[e.values.why] ?? "" });
function advice(b) {
  const w = S.t.say;
  const e = energy(b);
  const st = b.stores;
  if (st.oxygen <= 0) return [w.noOxygen, "bad"];
  if (st.water <= 0) return [w.noWater, "bad"];
  if (b.why === "cold") return [w.cold, "bad"];
  if (st.food <= 0) return [w.noFood, "bad"];
  if (b.leak) return [b.jobs.repair ? w.leak : w.leakNobody, "bad"];
  for (const id of ["oxygen", "water"]) if (lasts(b, id) < 30) return [fill(w[`${id}Soon`], { n: num(lasts(b, id)) }), "bad"];
  if (lasts(b, "food") < LENGTH - b.sol && lasts(b, "food") < 80) return [fill(w.foodSoon, { n: num(lasts(b, "food")) }), "warn"];
  if (b.storm?.big) return [w.bigStorm, "warn"];
  if (e.given < e.wanted * 0.97) return [e.nightShort > 1 && e.made > e.wanted ? w.night : w.power, "warn"];
  const broken = Object.keys(b.parts).find((id) => b.parts[id].broken);
  if (broken && !b.jobs.repair) return [fill(w.broken, { part: S.t.parts[broken][0] }), "warn"];
  if (b.dust > 0.2) return [w.dust, "warn"];
  if (idle(b)) return [w.idle, ""];
  if (!b.queue.length && b.stores.material >= 15) return [w.build, ""];
  return [w.good, ""];
}

// ---- Refreshing -----------------------------------------------------------------------------------

const draw = () => {
  if (painter?.w) drawBase(painter, G.base, S.t.scene, G.time);
};
function slow() {
  const b = G.base;
  const { t } = S;
  const e = energy(b);
  hud.update({
    sol: [`${Math.min(LENGTH, Math.floor(b.sol))} / ${LENGTH}`, t.hud.solNote],
    crew: [`${b.crew} / ${CREW}`, `${t.hud.health} ${num(b.health)} %`, b.health < 40 ? "bad" : b.health < 75 ? "warn" : ""],
    energy: [`${num(e.made)} kWh`, fill(t.hud.needs, { n: num(e.wanted) }), e.given < e.wanted * 0.97 ? "bad" : ""],
    sun: [percent(sunlight(b)), fill(t.hud.dust, { n: num(b.dust * 100) }), b.storm ? "warn" : ""],
    science: [num(b.science), fill(t.hud.goal, { n: SCIENCE }), b.science >= SCIENCE ? "good" : ""],
    material: [num(Math.floor(b.stores.material)), fill(t.hud.spare, { n: num(Math.floor(b.stores.parts)) }), b.stores.parts < 1 ? "warn" : ""],
  });
  const [text, kind] = over(b) ? [t.over[`s${result(b)}`], result(b) > 1 ? "good" : "bad"] : b.choice ? [t.choices[b.choice.id].title, "warn"] : advice(b);
  put($("say"), text);
  $("say").className = `say ${kind}`;
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${text}`);
  if (kind === "bad" && G.told !== text) shell.announce(text);
  G.told = kind === "bad" ? text : "";
  question();
  const lines = b.log.slice(-8).reverse();
  const key = `${t.code}${b.log.length}${lines[0]?.sol}${lines[0]?.id}`;
  if ($("log").dataset.key !== key) {
    $("log").dataset.key = key;
    $("log").replaceChildren(...(lines.length ? lines.map((x) => h("li", {}, h("b", {}, `${t.sol} ${x.sol}`), ` ${line(x)}`)) : [h("li", {}, t.noLog)]));
  }
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  $("play").disabled = Boolean(b.choice);
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
function question() {
  const b = G.base;
  const box = $("choice");
  const key = b.choice ? `${S.t.code}${b.choice.id}${Math.floor(b.sol)}` : "";
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.hidden = !b.choice;
  if (!b.choice) return box.replaceChildren();
  const w = S.t.choices[b.choice.id];
  box.replaceChildren(h("h3", {}, w.title), h("p", {}, w.text), h("div", { class: "options" }, CHOICES[b.choice.id].map((id) => h("button", { type: "button", "data-k": `answer-${id}`, onclick: () => {
    choose(b, id);
    if (G.resume) clock.set(true);
    refresh();
    $("play").focus();
  } }, h("b", {}, w.answers[id][0]), h("span", {}, w.answers[id][1])))));
  return shell.announce(`${w.title} ${w.text}`);
}
const ui = makeUi(refresh);
const clock = makeClock({
  step(dt) {
    G.time += dt / clock.speed;
    step(G.base, dt);
    if (G.base.choice) G.resume = clock.playing;
    if (over(G.base)) finish();
  },
  draw, slow, done: () => over(G.base) || Boolean(G.base.choice),
});
function finish() {
  const stars = result(G.base);
  const id = G.base.start;
  if (stars <= (G.best[id] ?? -1)) return;
  G.best[id] = stars;
  shell.save("best", JSON.stringify(G.best));
  starts();
}
function restart(id = G.base.start, fresh = false) {
  if (fresh) G.stories += 1;
  G.base = newBase(id, fresh ? STARTS[id].seed + 100 * G.stories : undefined);
  G.told = "";
  shell.announce("");
}
const go = () => {
  if (over(G.base)) restart();
  clock.set(!clock.playing);
  refresh();
};

// ---- Building the page ----------------------------------------------------------------------------

function starts() {
  const { t } = S;
  $("starts")?.replaceChildren(...Object.keys(STARTS).map((id) => {
    const best = G.best[id];
    return h("button", { type: "button", "data-k": `start-${id}`, "aria-pressed": String(id === G.base.start), onclick: () => {
      clock.set(false);
      restart(id);
      starts();
      document.querySelector(`[data-k="start-${id}"]`).focus();
      if (!calm.matches) clock.set(true);
      refresh();
    } }, t.starts[id][0], best === undefined ? null : h("span", { class: "stars" }, h("span", { "aria-hidden": "true" }, "★".repeat(best) + "☆".repeat(3 - best)), h("span", { class: "sr" }, fill(t.starText, { n: best }))));
  }));
  if ($("start-text")) put($("start-text"), t.starts[G.base.start][1]);
}
function stores(t) {
  return h("dl", { class: "stores" }, ["oxygen", "water", "food"].map((id) => {
    const value = h("span", { class: "value" });
    const note = h("small", {});
    ui.also(() => {
      const left = lasts(G.base, id);
      put(value, `${num(G.base.stores[id])} kg`);
      put(note, Number.isFinite(left) ? fill(t.lasts, { n: num(left) }) : t.grows);
      const kind = id === "food" ? (left < 40 ? "bad" : "") : left < 30 ? "bad" : left < 60 ? "warn" : "";
      if (value.className !== `value ${kind}`) value.className = `value ${kind}`;
    });
    return h("div", { "data-k": `store-${id}` }, h("dt", {}, t.stores[id]), h("dd", {}, value, note));
  }));
}
function jobs(t) {
  const rest = h("p", { class: "help", id: "rest" });
  ui.also(() => put(rest, G.base.hiding ? t.hiding : fill(t.rest, { n: Math.max(0, idle(G.base)) })));
  return [...JOBS.map((job) => {
    const n = h("output", { "data-k": `job-${job}` });
    ui.also(() => put(n, String(G.base.jobs[job])));
    const [name, what] = t.jobs[job];
    const less = ui.button(`${job}-less`, "−", () => assign(G.base, job, -1), { off: () => G.base.jobs[job] <= 0 });
    const more = ui.button(`${job}-more`, "+", () => assign(G.base, job, 1), { off: () => idle(G.base) <= 0 });
    less.setAttribute("aria-label", `${t.less}: ${name}`);
    more.setAttribute("aria-label", `${t.more}: ${name}`);
    return h("div", { class: "job" }, h("div", {}, h("b", {}, name), h("small", {}, what)), h("div", { class: "count" }, less, n, more));
  }), rest];
}
function parts(t) {
  return h("div", { class: "parts" }, Object.keys(PARTS).map((id) => {
    const state = h("small", {});
    const row = h("div", { class: "part", "data-k": `part-${id}` }, h("div", {}, h("b", {}, t.parts[id][0]), h("small", {}, t.parts[id][1]), state));
    ui.also(() => {
      const p = G.base.parts[id];
      const ok = working(G.base, id);
      const share = energy(G.base).share[id];
      const words = [p.n ? fill(t.works, { ok, n: p.n }) : t.none];
      if (share !== undefined && ok) words.push(p.on ? fill(t.gets, { n: num(share * 100) }) : t.off);
      if (id === "greenhouse" && ok) words.push(fill(t.grown, { n: num(p.grown * 100) }));
      put(state, words.join(" · "));
      state.className = p.broken || (share !== undefined && p.on && ok && share < 0.9) ? "state warn" : "state";
    });
    if (USERS.includes(id) && id !== "habitat") {
      const box = ui.check(`on-${id}`, t.on, () => G.base.parts[id].on, (v) => { G.base.parts[id].on = v; });
      box.querySelector("input").setAttribute("aria-label", `${t.parts[id][0]}: ${t.on}`);
      row.append(box);
    }
    return row;
  }));
}
function building(t) {
  const queue = h("p", { class: "help", id: "queue" });
  ui.also(() => {
    const b = G.base;
    put(queue, b.queue.length ? `${t.queue}: ${b.queue.map((q, i) => t.parts[q.id][0] + (i ? "" : ` (${num(100 * (1 - Math.max(0, q.left) / q.all))} %)`)).join(", ")}.${b.jobs.build ? "" : ` ${t.nobody}`}` : t.noQueue);
  });
  return [h("div", { class: "seg" }, BUILDS.map((id) => ui.button(`build-${id}`, `${t.parts[id][0]} (${PARTS[id].cost})`, () => order(G.base, id), { off: () => over(G.base) || G.base.stores.material < PARTS[id].cost || G.base.queue.length >= 5 }))), queue,
    ui.button("cancel", t.cancel, () => cancel(G.base), { off: () => !G.base.queue.length })];
}
function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["sol", "crew", "energy", "sun", "science", "material"].map((key) => [key, t.hud[key]]));
  const bar = clockBar(t, clock, { play: go, restart: () => { restart(); refresh(); }, speeds: [0.5, 1, 2, 5] });
  bar.append(h("button", { type: "button", "data-k": "fresh", onclick: () => { restart(G.base.start, true); refresh(); } }, t.fresh));
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.startsTitle), h("div", { class: "seg", id: "starts" }), h("p", { id: "start-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", "aria-label": t.scene.title }),
        h("div", { class: "card choice", id: "choice", hidden: true }),
        bar,
        h("p", { class: "say", id: "say" }),
        stores(t),
        hud.el,
        h("section", { class: "card low" }, h("h3", {}, t.logTitle), h("ol", { id: "log" }))),
      h("section", { class: "card side" },
        h("h2", {}, t.jobsTitle), ...jobs(t),
        h("div", { class: "see" }, h("h3", {}, t.buildTitle), ...building(t)),
        h("div", { class: "see" }, h("h3", {}, t.partsTitle), h("p", { class: "help" }, t.partsHelp), parts(t),
          ui.check("saving", t.saving, () => G.base.saving, (v) => { G.base.saving = v; }), h("p", { class: "help" }, t.savingHelp)))),
    h("p", { class: "card short" }, t.short),
  );
  starts();
  painter = makePainter($("canvas"));
  watch.disconnect();
  watch.observe($("canvas"));
  painter.resize();
  refresh();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
const wanted = new URLSearchParams(location.search).get("start");
if (Object.hasOwn(STARTS, wanted ?? "")) restart(wanted);
shell.start();
document.fonts.ready.then(draw);
if (!calm.matches) clock.set(true);
refresh();
/** For the tests: moves time by n steps of 1/60 sol, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => structuredClone({ ...G.base, random: null }),
  ask: (id) => {
    G.base.choice = { id };
    refresh();
  },
};
