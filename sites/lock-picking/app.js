// The lock on the canvas, the hand (mouse, finger or arrows), the D key and the controls.
import { $, h } from "./dom.js?v=1d31a0a0c5";
import { binding, felt, GOALS, hold, idle, LINE, LOCKS, loose, makeLock, makePins, mix, shaky, SOFT, step, TOOLS, TYPES } from "./model.js?v=1d31a0a0c5";
import { makePainter } from "./paint.js?v=1d31a0a0c5";
import { drawFront, drawScene, place } from "./scene.js?v=1d31a0a0c5";
import { calm, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=1d31a0a0c5";
import { makeSound } from "./sound.js?v=1d31a0a0c5";
import { SOURCES } from "./sources.js?v=1d31a0a0c5";
import { EN } from "./text-en.js?v=1d31a0a0c5";
import { SV } from "./text-sv.js?v=1d31a0a0c5";

const STEP = 1 / 120;
const G = {
  kind: "first", spec: { ...LOCKS.first }, seed: 1, pins: null, lock: null, edit: 0, see: "all", hints: false, shake: true, strict: true, mix: true, sound: true, latch: false,
  want: { x: 1.2, y: -4, down: false, force: 0.45, tool: "hook" }, tools: new Set(), last: null, over: false, touch: null, left: 0, clicks: 0, buzz: true, buzzed: 0, buzzes: 0, byMouse: false, blind: true, done: new Set(), best: {},
};
const shell = makeShell({ slug: "lock-picking", SV, EN, SOURCES, build });
const { S } = shell;
const sound = makeSound();
let painter = null;
let front = null;
let hud = null;
const num = (x, d = 0) => (Math.abs(x) < 1e-9 ? 0 : x).toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const percent = (x) => x.toLocaleString(S.t.locale, { style: "percent" });
for (const id of (shell.load("goals") ?? "").split(",")) if (GOALS.some((g) => g.id === id)) G.done.add(id);
for (const part of (shell.load("times") ?? "").split(",")) {
  const [kind, time] = part.split(":");
  if (Object.hasOwn(LOCKS, kind) && Number(time) > 0) G.best[kind] = Number(time);
}

/** The same lock from the start: every pin down, the clock at zero. */
function reset() {
  G.lock = makeLock(G.spec, G.pins);
  G.lock.look = G.spec.look;
  G.tools = new Set();
  G.last = null;
  G.blind = true;
  G.want.down = false;
}
function choose(kind, seed = G.seed) {
  Object.assign(G, { kind, seed, edit: 0 });
  if (kind !== "own") G.spec = { ...LOCKS[kind] };
  G.pins = makePins(G.spec, seed);
  reset();
}
function goals() {
  const { lock, want } = G;
  const r = { open: lock.open, picked: lock.open && !G.tools.has("key") && !G.tools.has("wrong"), tool: want.tool, press: lock.press, count: lock.pins.length, jams: lock.jams, spools: lock.pins.filter((p) => p.type === "spool").length, blind: G.blind };
  for (const g of GOALS) if (!G.done.has(g.id) && g.test(r)) {
    G.done.add(g.id);
    shell.save("goals", [...G.done].join(","));
  }
  if (lock.open && r.picked && Object.hasOwn(LOCKS, G.kind) && !(G.best[G.kind] <= lock.time)) {
    G.best[G.kind] = Math.round(lock.time * 10) / 10 || 0.1;
    shell.save("times", Object.entries(G.best).map(([k, t]) => `${k}:${t}`).join());
  }
}
function heard() {
  for (const e of G.lock.events) {
    if (["set", "hang", "jam", "fail", "open"].includes(e.kind) || (e.kind === "tick" && G.last?.kind !== "set")) G.last = { ...e, at: performance.now() };
    if (e.kind === "drop" && G.lock.press === 0) G.last = null;
    if (e.kind === "fail") {
      if (!G.byMouse) G.want.y = -1; // a mouse has to be lowered by hand
      if (G.mix) mix(G.lock, Math.random);
    }
    if (e.kind === "open") {
      G.clicks += 1;
      if (G.sound) sound.click();
      goals();
      shell.announce(fill(S.t.say.open, { t: num(G.lock.time, 1) }));
    } else if (!["drop", "tick"].includes(e.kind)) shell.announce(fill(S.t.say[e.kind], { n: G.see === "all" ? num(e.pin + 1) : "?" }));
  }
  G.lock.events.length = 0;
}
function draw() {
  if (painter?.w) drawScene(painter, { lock: G.lock, tool: G.want.tool, see: G.see, hints: G.hints, shake: G.shake, calm: calm.matches, words: S.t.canvas });
  if (front?.w) drawFront(front, G.lock, { down: G.want.down, words: S.t.canvas });
}
/** A phone that can also shakes in the hand, for as long as a finger holds the pick against a loose pin. */
function buzz() {
  if (!G.buzz || !G.shake || !G.touch || !navigator.vibrate || performance.now() - G.buzzed < 120 || !shaky(G.lock, G.want.tool).length) return;
  G.buzzed = performance.now();
  G.buzzes += 1;
  navigator.vibrate(60);
}
const clock = makeClock({
  step: (dt) => {
    G.left += dt;
    while (G.left >= STEP) {
      G.left -= STEP;
      G.want.strict = G.strict && G.shake; // without the shaking there would be no warning
      step(G.lock, G.want, STEP);
      if (G.want.down) {
        G.tools.add(G.want.tool);
        if (G.see === "all") G.blind = false;
      }
      heard();
    }
    goals();
    buzz();
  }, draw, slow, done: () => idle(G.lock, G.want),
});
const wake = () => clock.set(true);

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const { say } = S.t;
  const { lock, want, last } = G;
  const key = want.tool === "key" || want.tool === "wrong";
  if (lock.open) return [fill(key ? say.key : say.open, { t: num(lock.time, 1) }), "good"];
  if (!want.down && !lock.press) return [lock.begun ? say.released : key ? say.keyFirst : say.start, ""];
  if (lock.slip || (last?.kind === "fail" && performance.now() - last.at < 2500)) return [say.fail, "bad"];
  if (want.down && want.force < hold(lock.spring)) return [say.loose, "warn"];
  const n = (p) => num(lock.pins.indexOf(p) + 1);
  const jammed = lock.pins.find((p) => p.over);
  if (want.tool === "wrong") return [say.wrong, "bad"];
  if (G.see !== "all") {
    if (jammed) return [say.blindJam, "bad"];
    if (last && performance.now() - last.at < 1500) return [fill(say.blind[last.kind] ?? say.blind.none, {}), last.kind === "set" ? "good" : "warn"];
    return [G.shake ? say.blind.shake : say.blind.none, ""];
  }
  if (jammed) return [fill(say.jam, { n: n(jammed) }), "bad"];
  const [first] = binding(lock);
  if (!first) return [say.wait, ""];
  if (first.hung) return [fill(want.force > SOFT ? say.hang : say.hangSoft, { n: n(first) }), "warn"];
  if (G.shake && !G.hints) {
    const [bad] = shaky(lock, want.tool);
    if (bad) return [`${fill(calm.matches ? say.marked : say.shaky, { n: n(bad) })} ${G.strict && want.tool === "hook" && bad.lift > 0.15 ? say.careful : say.other}`, "warn"];
    const right = felt(lock, want.tool).find((p) => !p.set);
    if (right) return [fill(say.right, { n: n(right) }), "good"];
  }
  if (!G.hints) return [fill(G.shake ? (loose(lock).length ? say.still : say.last) : say.count, { a: num(lock.pins.filter((p) => p.set).length), b: num(lock.pins.length) }), ""];
  return [fill(last?.kind === "set" ? say.next : say.bind, { n: n(first) }), last?.kind === "set" ? "good" : ""];
}
function slow() {
  const { t } = S;
  const { lock, want } = G;
  const set = lock.pins.filter((p) => p.set).length;
  hud.update({
    pins: [G.see === "all" || lock.open ? `${num(set)} / ${num(lock.pins.length)}` : "?", t.hud.pinsNote, lock.open ? "good" : ""],
    angle: [`${num(lock.angle)}°`, t.hud.angleNote, lock.open ? "good" : ""],
    time: [`${num(lock.time, 1)} s`, G.best[G.kind] ? fill(t.hud.best, { t: num(G.best[G.kind], 1) }) : t.hud.timeNote],
    jams: [num(lock.jams), t.hud.jamsNote, lock.jams ? "warn" : ""],
  });
  const [text, tone] = told();
  put($("say"), text);
  $("say").className = `say ${tone}`;
  put($("intro"), t.locks[G.kind][1]);
  $("canvas").setAttribute("aria-label", `${t.scene} ${text}`);
  for (const el of $("locks").children) if (el.dataset.k.startsWith("lock-")) el.setAttribute("aria-pressed", String(el.dataset.k === `lock-${G.kind}`));
  $("hold").setAttribute("aria-pressed", String(want.down));
  put($("hold"), want.down ? t.holding : G.latch ? t.holdOnce : t.hold);
  for (const g of GOALS) {
    $(`goal-${g.id}`).className = G.done.has(g.id) ? "done" : "";
    put($(`mark-${g.id}`), G.done.has(g.id) ? "✓" : "○");
    $(`mark-${g.id}`).setAttribute("aria-label", G.done.has(g.id) ? t.reached : t.notReached);
  }
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
  wake();
};
const ui = makeUi(refresh);

// ---- The hand -------------------------------------------------------------------------------------

function press(down) {
  if (down) sound.wake();
  if (G.want.down === down) return;
  G.want.down = down;
  const { lock } = G;
  // A new try from the beginning: another pin may be the first one.
  if (down && G.mix && !lock.press && lock.pins.every((p) => !p.set && !p.over)) mix(lock, Math.random);
  refresh();
}
const toggle = (down) => {
  if (!G.latch) press(down);
  else if (down) press(!G.want.down);
};
function aim(x, y, byMouse = false) {
  G.byMouse = byMouse;
  G.want.x = Math.min(G.lock.pins.length + 0.4, Math.max(-0.4, x));
  // The hook stops at the line. The rake is pushed harder, and can jam a pin.
  G.want.y = Math.min(LINE + (G.want.tool === "rake" ? 2.6 : 0.25), Math.max(-4.2, y));
  wake();
}
function force(v) {
  G.want.force = Math.round(Math.min(1, Math.max(0.1, v)) * 20) / 20;
  refresh();
}
let held = null; // the code of the key that is down, so that a change of layout or capitals does not leave it stuck
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) {
    if (e.code === held) e.preventDefault();
    return;
  }
  const { target } = e;
  const typing = target instanceof HTMLSelectElement && !G.over;
  const soft = { 1: 0.3, 2: 0.45, 3: 0.85 }[e.key];
  if (typing) return;
  if (e.key.toLowerCase() === "d") {
    e.preventDefault();
    held = e.code;
    toggle(true);
  } else if (soft) force(soft);
  else if (e.key.toLowerCase() === "r") {
    reset();
    refresh();
  }
});
document.addEventListener("keyup", (e) => {
  if (e.code !== held) return;
  held = null;
  toggle(false);
});
const letGo = () => {
  held = null;
  press(false);
};
window.addEventListener("blur", letGo);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) letGo();
});
function hand(canvas) {
  const where = (e) => {
    const box = canvas.getBoundingClientRect();
    return place(painter, G.lock.pins.length).tip(e.clientX - box.left, e.clientY - box.top);
  };
  canvas.addEventListener("pointerenter", () => {
    G.over = true;
  });
  canvas.addEventListener("pointerleave", () => {
    G.over = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    const at = where(e);
    if (e.pointerType === "mouse") aim(at.x, at.y, true);
    else if (G.touch?.id === e.pointerId) { // a finger pushes the pick along, so that it does not hide it
      aim(G.want.x + at.x - G.touch.x, G.want.y + at.y - G.touch.y);
      Object.assign(G.touch, at);
    }
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    G.touch = { id: e.pointerId, ...where(e) };
    canvas.setPointerCapture(e.pointerId);
  });
  for (const kind of ["pointerup", "pointercancel"]) canvas.addEventListener(kind, () => {
    G.touch = null;
  });
  canvas.addEventListener("wheel", (e) => {
    if (!G.want.down) return; // the page scrolls as usual
    e.preventDefault();
    force(G.want.force - Math.sign(e.deltaY) * 0.05);
  }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const { x, y } = G.want;
    const go = { ArrowLeft: [Math.ceil(x) - 1, -1], ArrowRight: [Math.floor(x) + 1, -1], ArrowUp: [x, y < 0 ? 0 : y + 0.2], ArrowDown: [x, y - 0.2] }[e.key];
    if (!go) return;
    e.preventDefault();
    aim(e.key === "ArrowLeft" || e.key === "ArrowRight" ? Math.min(G.lock.pins.length - 1, Math.max(0, go[0])) : go[0], go[1]);
  });
}
function holdButton(t) {
  const b = h("button", { type: "button", id: "hold", class: "primary", "data-k": "hold" }, t.hold);
  b.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    b.setPointerCapture(e.pointerId);
    toggle(true);
  });
  for (const kind of ["pointerup", "pointercancel"]) b.addEventListener(kind, () => toggle(false));
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  b.addEventListener("keydown", (e) => {
    if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
    e.preventDefault();
    held = e.code;
    toggle(true);
  });
  return b;
}

// ---- Building the page ----------------------------------------------------------------------------

function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["pins", "angle", "time", "jams"].map((k) => [k, t.hud[k]]));
  const own = (key, set = (v) => v) => (v) => {
    G.spec = { ...G.spec, [key]: set(v) };
    if (key === "count") G.spec.spool = Math.min(G.spec.spool, v);
    if (key === "count" || key === "spool") G.spec.serrated = Math.min(G.spec.serrated, G.spec.count - G.spec.spool);
    G.kind = "own";
    if (key !== "wear" && key !== "spring") G.pins = makePins(G.spec, G.seed);
    G.edit = Math.min(G.edit, G.pins.length - 1);
    reset();
  };
  const slider = (key, o) => ui.slider(key, t[key], { value: () => G.spec[key], set: own(key), text: num, step: 1, min: 0, ...o });
  const flag = (key) => ui.check(`is-${key}`, t.checks[key], () => G[key], (v) => {
    G[key] = v;
    if (key === "latch") G.want.down = false;
  });
  const change = (o) => {
    G.pins = G.pins.map((p, i) => (i === G.edit ? { ...p, ...o } : p));
    G.kind = "own";
    const n = (type) => G.pins.filter((p) => p.type === type).length;
    G.spec = { ...G.spec, spool: n("spool"), serrated: n("serrated") };
    reset();
  };
  const pinNames = () => G.pins.map((_, i) => h("button", { type: "button", "data-k": `edit-${i}`, "aria-pressed": String(i === G.edit), onclick: () => {
    G.edit = i;
    refresh();
    $("edit").children[i].focus();
  } }, num(i + 1)));
  const canvas = h("canvas", { id: "canvas", role: "img", tabindex: "0", "aria-describedby": "how" });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.locksTitle), h("div", { class: "seg", id: "locks" }, [...Object.keys(LOCKS), "own"].map((k) => h("button", { type: "button", "data-k": `lock-${k}`, onclick: () => {
      choose(k);
      refresh();
    } }, t.locks[k][0]))), h("p", { id: "intro" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" }, h("p", { id: "how" }, t.how), h("div", { class: "view" }, canvas, h("canvas", { id: "front", role: "img", "aria-label": t.frontScene })), h("p", { class: "say", id: "say" }),
        h("div", { class: "seg", role: "group", "aria-label": t.ui.run }, holdButton(t),
          h("button", { type: "button", "data-k": "again", onclick: () => {
            reset();
            refresh();
          } }, t.again),
          h("button", { type: "button", "data-k": "new", onclick: () => {
            choose(G.kind, 1 + Math.floor(Math.random() * 1e6));
            refresh();
          } }, t.fresh)), hud.el),
      h("div", { class: "column" },
        h("section", { class: "card side" }, h("h2", {}, t.handTitle),
          ui.choice("tool", t.tool, Object.fromEntries(TOOLS.map((k) => [k, t.tools[k]])), () => G.want.tool, (v) => {
            G.want.tool = v;
            reset();
          }),
          ui.slider("force", t.force, { min: 0.1, max: 1, step: 0.05, value: () => G.want.force, text: (v) => `${percent(v)} · ${v < hold(G.spec.spring) ? t.forces[0] : v <= SOFT ? t.forces[1] : v <= 0.7 ? t.forces[2] : t.forces[3]}`, set: (v) => {
            G.want.force = v;
          } }), h("p", {}, t.forceText),
          ui.choice("see", t.see, t.sees, () => G.see, (v) => {
            G.see = v;
          }), flag("shake"), navigator.vibrate && flag("buzz"), flag("strict"), flag("mix"), flag("hints"), flag("sound"), flag("latch")),
        h("section", { class: "card side" }, h("h2", {}, t.lockTitle), h("p", {}, t.lockText),
          slider("count", { min: 1, max: 7 }), slider("wear", { max: 1, step: 0.05, text: percent }), slider("spring", { max: 1, step: 0.05, text: percent }),
          ui.slider("spool", t.spool, { min: 0, max: 7, step: 1, value: () => G.spec.spool, text: num, set: own("spool", (v) => Math.min(v, G.spec.count)) }),
          ui.slider("serrated", t.serrated, { min: 0, max: 7, step: 1, value: () => G.spec.serrated, text: num, set: own("serrated", (v) => Math.min(v, G.spec.count - G.spec.spool)) })),
        h("section", { class: "card side" }, h("h2", {}, t.pinTitle), h("p", {}, t.pinText), h("div", { class: "seg", id: "edit", role: "group", "aria-label": t.pinTitle }),
          ui.choice("type", t.type, Object.fromEntries(TYPES.map((k) => [k, t.types[k]])), () => G.pins[G.edit].type, (v) => change({ type: v }))),
        h("section", { class: "card side" }, h("h2", {}, t.goalsTitle), h("ul", { id: "goals" }, GOALS.map((g) => h("li", { id: `goal-${g.id}` }, h("span", { id: `mark-${g.id}`, class: "mark", role: "img" }), h("div", {}, h("strong", {}, t.goals[g.id][0]), h("p", {}, t.goals[g.id][1])))))))),
    h("p", { class: "card short" }, t.short),
  );
  ui.also(() => {
    if ($("edit").children.length !== G.pins.length) $("edit").replaceChildren(...pinNames());
    [...$("edit").children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === G.edit)));
  });
  watch.disconnect();
  painter = makePainter(canvas);
  front = makePainter($("front"));
  for (const p of [painter, front]) {
    p.resize();
    watch.observe(p.g.canvas);
  }
  hand(canvas);
  refresh();
}
const watch = new ResizeObserver(() => {
  const [a, b] = [painter?.resize(), front?.resize()];
  if (a || b) draw();
});
choose("first");
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ kind: G.kind, spec: G.spec, seed: G.seed, want: { ...G.want }, see: G.see, open: G.lock.open, angle: G.lock.angle, time: G.lock.time, jams: G.lock.jams, tip: { ...G.lock.tip }, pins: G.lock.pins.map((p) => ({ ...p })), bound: binding(G.lock).map((p) => G.lock.pins.indexOf(p)), loose: loose(G.lock).map((p) => G.lock.pins.indexOf(p)), shaky: shaky(G.lock, G.want.tool).map((p) => G.lock.pins.indexOf(p)), slip: G.lock.slip, clicks: G.clicks, buzzes: G.buzzes, goals: [...G.done], best: { ...G.best }, playing: clock.playing }),
  /** Where on the canvas a height at a pin is. */
  at: (i, mm) => {
    const p = place(painter, G.lock.pins.length);
    return [p.x(i), p.y(mm)];
  },
};
