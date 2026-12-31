// The editor and the four steps. Everything is worked out again when the text changes; the clock only shows it bit by bit.
import { $, h } from "./dom.js?v=b046eee09f";
import { compile, covering, count, finished, LONGEST, OPS } from "./compiler.js?v=b046eee09f";
import { EXAMPLES } from "./examples.js?v=b046eee09f";
import { GOALS } from "./goals.js?v=b046eee09f";
import { makeMachine } from "./machine.js?v=b046eee09f";
import { makePainter } from "./paint.js?v=b046eee09f";
import { drawMachine, drawTree, drawWords, layout } from "./scene.js?v=b046eee09f";
import { clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=b046eee09f";
import { SOURCES } from "./sources.js?v=b046eee09f";
import { EN } from "./text-en.js?v=b046eee09f";
import { SV } from "./text-sv.js?v=b046eee09f";

const VIEWS = ["words", "tree", "code", "run"];
const RATE = { words: 7, tree: 5, code: 4, run: 3 }; // steps per second
const LIMIT = 200000; // instructions at one press of a button
const G = { view: "words", source: EXAMPLES.sum, from: "sum", optimise: false, whole: false, part: 0, shown: 0, picked: null, done: new Set(), r: null, order: [], plan: null, machine: null, hit: () => null, byAddress: new Map() };
const shell = makeShell({ slug: "compiler-inside", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
let hud = null;
const num = (x) => x.toLocaleString(S.t.locale);
for (const id of (shell.load("goals") ?? "").split(",")) if (GOALS.some((g) => g.id === id)) G.done.add(id);

// ---- The state ------------------------------------------------------------------------------------

/** How many things there are to show in a step. Null when the program did not get that far. */
const size = (view) => ({ words: G.r.trouble && !G.r.tokens.length ? null : G.r.tokens.length, tree: G.r.tree && G.order.length, code: G.r.code?.list.length ?? null, run: G.r.code ? Infinity : null })[view];
function work() {
  G.r = compile(G.source, { optimise: G.optimise });
  G.order = G.r.tree ? finished(G.r.small ?? G.r.tree) : [];
  G.plan = null;
  G.byAddress = new Map(G.r.code?.list.map((i) => [i.address, i]));
  G.machine = G.r.code ? makeMachine(G.r.code) : null;
  G.part = 0;
  G.picked = null;
  G.shown = G.view === "run" ? 0 : size(G.view) ?? 0;
  clock.set(false);
}
function show(view, going = false) {
  G.view = view;
  G.part = 0;
  G.picked = null;
  if (view === "run") {
    if (G.r.code) G.machine = makeMachine(G.r.code);
    G.shown = 0;
  } else G.shown = size(view) ?? 0;
  if (!going) clock.set(false);
}
/** One word, one part of the tree or one instruction more. When a step is finished the next one begins. */
function advance() {
  if (G.view === "run") {
    if (!G.machine || G.machine.over) return false;
    G.machine.step();
    G.shown = G.machine.steps;
    return true;
  }
  if (G.shown < (size(G.view) ?? 0)) {
    G.shown += 1;
    return true;
  }
  const next = VIEWS[VIEWS.indexOf(G.view) + 1];
  if (size(next) === null || (next !== "run" && !size(next))) return false;
  show(next, true);
  G.shown = 0;
  return true;
}
const stuck = () => {
  if (G.view === "run") return !G.machine || Boolean(G.machine.over);
  if (G.shown < (size(G.view) ?? 0)) return false;
  const next = size(VIEWS[VIEWS.indexOf(G.view) + 1]);
  return next === null || next === 0;
};
/** The instruction that is next to run, or the one where the machine stopped. */
const coming = () => (G.machine ? G.byAddress.get(G.machine.over ? G.machine.last : G.machine.at) : null);
/** The thing in focus: { span, node, token, at } */
function focus() {
  if (G.view === "words") {
    const i = G.picked ?? (G.shown ? G.shown - 1 : null);
    const t = G.r.tokens[i];
    return t && (G.picked !== null || G.shown < G.r.tokens.length || clock.playing) ? { i, span: t.span } : {};
  }
  if (G.view === "tree") {
    const node = G.picked ?? (G.shown && (G.shown < G.order.length || clock.playing) ? G.order[G.shown - 1] : null);
    return node ? { node, span: node.span } : {};
  }
  const i = G.view === "run" ? coming() : G.r.code?.list[G.picked ?? (G.shown && (G.shown < G.r.code.list.length || clock.playing) ? G.shown - 1 : -1)];
  return i ? { i, node: i.node, span: i.span } : {};
}
function reward() {
  for (const g of GOALS) if (!G.done.has(g.id) && g.test({ source: G.source, result: G.r, machine: G.machine, optimise: G.optimise, from: G.from })) {
    G.done.add(g.id);
    shell.save("goals", [...G.done].join(","));
    shell.announce(fill(S.t.goalDone, { name: S.t.goals[g.id][0] }));
  }
}
const clock = makeClock({
  step: (dt) => {
    G.part += dt * RATE[G.view];
    while (G.part >= 1) {
      G.part -= 1;
      if (!advance()) {
        G.part = 0;
        break;
      }
    }
  }, draw, slow, done: stuck,
});

// ---- Drawing --------------------------------------------------------------------------------------

/** The text again in colours, exactly under the letters of the editor. */
function colour() {
  const { tokens, trouble } = G.r;
  const span = trouble?.span ?? focus().span;
  const [from, to] = span ? [Math.min(span[0], G.source.length ? G.source.length - 1 : 0), span[1]] : [-1, -1];
  const mark = [span && from >= span[1] && from > 0 && trouble ? span[1] - 1 : from, Math.max(to, from + (trouble ? 1 : 0))];
  const parts = [];
  const add = (a, b, kind) => {
    const cuts = [a, ...mark.filter((c) => c > a && c < b), b];
    for (let i = 0; i + 1 < cuts.length; i += 1) {
      const lit = span && cuts[i] >= mark[0] && cuts[i + 1] <= mark[1];
      if (cuts[i] < cuts[i + 1]) parts.push(h("span", { class: `${kind}${lit ? (trouble ? " error" : " lit") : ""}` }, G.source.slice(cuts[i], cuts[i + 1])));
    }
  };
  let at = 0;
  for (const t of tokens) {
    add(at, t.span[0], "rest");
    add(...t.span, t.kind);
    at = t.span[1];
  }
  add(at, G.source.length, "rest");
  $("paint").replaceChildren(...parts, "\n");
  $("paint").scrollTop = $("source").scrollTop;
  $("paint").scrollLeft = $("source").scrollLeft;
}
/** An instruction as it is written for people: a name when there is one, otherwise the number. */
const instruction = (i) => {
  if (!i) return "";
  if (i.arg === null) return i.op;
  return `${i.op} ${i.op === "ENTER" ? i.arg.join(" ") : i.note || i.arg}`;
};
function draw() {
  if (!painter?.w) return;
  const { t } = S;
  const f = focus();
  if (G.view === "run" && G.machine) G.hit = drawMachine(painter, { machine: G.machine, next: G.machine.over ? "" : instruction(coming()), names: (start) => G.r.code.fns.get(start), words: t.canvas });
  else if (G.view === "words" || !G.r.tree) G.hit = drawWords(painter, { source: G.source, tokens: G.r.tokens, count: G.view === "words" ? G.shown : G.r.tokens.length, now: G.view === "words" ? f.i : null });
  else {
    G.plan ??= layout(G.r.small ?? G.r.tree, t.program);
    const lit = new Set(G.view === "tree" || !G.r.code ? G.order.slice(0, G.shown) : G.r.code.list.slice(0, G.shown).map((i) => i.node));
    G.hit = drawTree(painter, { plan: G.plan, lit, now: f.node, all: G.whole });
  }
}
const line = (at) => G.source.slice(0, at).split("\n").length;
/** A part of the tree in words. */
const explain = (n) => fill(S.t.nodes[n.kind === "binary" ? "binary" : n.kind], { v: n.value, name: n.name, op: S.t.signs[n.op] ?? n.op, text: n.text, n: n.params?.length ?? n.kids.length });
function told() {
  const { say } = S.t;
  const { r, machine: m } = G;
  if (r.trouble) return [fill(say.trouble, { line: num(line(Math.max(0, r.trouble.span[0] - 1))), why: fill(S.t.troubles[r.trouble.id], r.trouble.words) }), "bad"];
  const f = focus();
  if (G.view === "words") {
    if (!r.tokens.length) return [say.nothing, "warn"];
    if (f.span) return [fill(say.word, { text: r.tokens[f.i].text, kind: S.t.kinds[r.tokens[f.i].kind] }), ""];
    return [fill(G.shown ? say.words : say.start, { n: num(r.tokens.length) }), G.shown ? "good" : ""];
  }
  if (G.view === "tree") return f.node ? [explain(f.node), ""] : [fill(G.shown ? say.tree : say.treeStart, { n: num(G.order.length) }), G.shown ? "good" : ""];
  if (G.view === "code") return f.i ? [`${instruction(f.i)}: ${S.t.ops[f.i.op]}`, ""] : [fill(G.shown ? say.code : say.codeStart, { n: num(r.code.list.length), b: num(r.code.bytes.length) }), G.shown ? "good" : ""];
  if (m.over) return [fill(say.over[m.over], { n: num(m.steps), line: num(line(coming()?.span[0] ?? 0)) }), m.over === "done" ? "good" : "bad"];
  if (m.steps >= LIMIT && !clock.playing) return [fill(say.long, { n: num(m.steps) }), "warn"];
  return [`${instruction(coming())}: ${S.t.ops[coming().op]}`, ""];
}
/** The lists are only built when the program is a new one. */
function lists() {
  const { t } = S;
  $("tokens").replaceChildren(...G.r.tokens.slice(0, 300).map((w, i) => h("button", { type: "button", class: `token ${w.kind}`, title: t.kinds[w.kind], onclick: () => pick(i) }, w.text)));
  $("code").replaceChildren(...(G.r.code?.list ?? []).slice(0, 500).flatMap((i, n) => [
    ...(i.op === "ENTER" ? [h("tr", { class: "head" }, h("th", { colspan: "4", scope: "colgroup" }, i.note ? `fn ${i.note}` : t.program))] : []),
    h("tr", { "data-n": n }, h("td", {}, i.address), h("td", { class: "bytes" }, i.bytes.map((b) => b.toString(16).padStart(2, "0")).join(" ")), h("td", {}, h("button", { type: "button", class: "ins", title: t.ops[i.op], onclick: () => pick(n) }, i.op)), h("td", {}, i.op === "ENTER" ? i.arg.join(" ") : [i.arg ?? "", i.note ? h("small", {}, ` ${i.note}`) : ""])),
  ]));
}
function pick(what) {
  clock.set(false);
  if (G.view === "run") G.view = "code";
  G.shown = size(G.view) ?? 0;
  G.picked = what;
  refresh();
}
let built = null;
let glow = null;
function slow() {
  reward();
  const { t } = S;
  const { r, machine: m } = G;
  if (built !== r) lists();
  built = r;
  hud.update({
    words: [num(r.tokens.length), t.hud.wordsNote],
    nodes: [r.tree ? num(G.order.length) : "–", t.hud.nodesNote],
    bytes: [r.code ? num(r.code.bytes.length) : "–", r.code ? fill(t.hud.bytesNote, { n: num(r.code.list.length) }) : ""],
    steps: [m ? num(m.steps) : "–", t.hud.stepsNote],
  });
  const [text, tone] = told();
  put($("say"), text);
  $("say").className = `say ${tone}`;
  const again = G.view === "run" && Boolean(m?.over);
  put($("play"), t.ui[clock.playing ? "pause" : again ? "again" : "play"]);
  $("play").disabled = stuck() && !again;
  $("one").disabled = stuck();
  $("end").disabled = !r.code || again;
  $("canvas").setAttribute("aria-label", `${t.scene[G.view]} ${text}`);
  $("source").setAttribute("aria-invalid", String(Boolean(r.trouble)));
  for (const el of $("views").children) el.setAttribute("aria-pressed", String(el.dataset.k === `view-${G.view}`));
  for (const el of $("examples").children) el.setAttribute("aria-pressed", String(EXAMPLES[el.dataset.k.slice(3)] === G.source));
  $("panel-words").hidden = G.view !== "words";
  $("panel-tree").hidden = G.view !== "tree";
  $("panel-code").hidden = !["code", "run"].includes(G.view);
  $("panel-out").hidden = G.view !== "run";
  const f = focus();
  if (G.view === "words") [...$("tokens").children].forEach((el, i) => {
    el.classList.toggle("off", i >= G.shown);
    el.classList.toggle("now", i === f.i);
  });
  if (r.code) {
    put($("saved"), fill(t.saved, { a: num(r.plain.bytes.length), b: num(r.code.bytes.length) }));
    $("saved").hidden = !G.optimise;
    const at = f.i && G.view !== "words" ? r.code.list.indexOf(f.i) : -1;
    const row = at >= 0 ? $("code").querySelector(`[data-n="${at}"]`) : null;
    if (glow !== row) glow?.classList.remove("now");
    row?.classList.add("now");
    if (row && glow !== row) {
      const box = $("codebox");
      const top = row.offsetTop - box.clientHeight / 2;
      box.scrollTop = Math.max(0, top);
    }
    glow = row;
    const off = G.view === "code" ? G.shown : Infinity;
    for (const el of $("code").querySelectorAll("[data-n]")) el.classList.toggle("off", Number(el.dataset.n) >= off);
  } else $("saved").hidden = true;
  put($("out"), m?.out.length ? m.out.join("\n") : t.noOut);
  $("part").replaceChildren(...(f.node && G.view === "tree" ? [h("strong", {}, G.source.slice(...f.node.span).replace(/\s+/g, " ").slice(0, 80)), h("p", {}, explain(f.node)), f.node.was ? h("p", {}, t.early) : ""] : [h("p", {}, t.pickPart)]));
  colour();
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
};
const ui = makeUi(refresh);
function write(source, from = G.from) {
  G.source = source.slice(0, LONGEST + 1);
  G.from = from;
  if ($("source").value !== G.source) $("source").value = G.source;
  shell.save("source", G.source);
  shell.save("from", G.from);
  work();
  refresh();
}
/** The caret chooses the word or the part of the tree it stands in. */
function caret() {
  const el = $("source");
  if (G.r.trouble || clock.playing) return;
  const span = [el.selectionStart, el.selectionEnd];
  if (G.view === "words") {
    const i = G.r.tokens.findIndex((t) => t.span[0] <= span[0] && t.span[1] >= span[1]);
    if (i < 0) return;
    G.picked = i;
  } else if (G.view === "tree") G.picked = covering(G.r.small, span);
  else return;
  G.shown = size(G.view);
  refresh();
}

// ---- Building the page ----------------------------------------------------------------------------

function build(t) {
  ui.clear();
  G.plan = null;
  built = null;
  glow = null;
  hud = makeHud(t.hud.title, ["words", "nodes", "bytes", "steps"].map((k) => [k, t.hud[k]]));
  const bar = clockBar(t, clock, {
    play: () => {
      if (G.view === "run" && G.machine?.over) show("run");
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      show("words");
      G.shown = 0;
      refresh();
    }, speeds: [0.5, 1, 2, 5, 20, 100],
  });
  bar.append(h("button", { type: "button", id: "one", "data-k": "one", onclick: () => {
    clock.set(false);
    if (G.picked !== null) G.picked = null;
    advance();
    refresh();
  } }, t.one), h("button", { type: "button", id: "end", "data-k": "end", onclick: () => {
    if (G.view !== "run") show("run");
    clock.set(false);
    for (let i = 0; i < LIMIT && G.machine.step(); i += 1);
    G.shown = G.machine.steps;
    refresh();
    shell.announce(told()[0]);
  } }, t.end));
  const source = h("textarea", { id: "source", "data-k": "source", rows: "10", spellcheck: "false", autocomplete: "off", autocapitalize: "off", wrap: "off", maxlength: String(LONGEST), "aria-describedby": "say", oninput: (e) => write(e.target.value), onscroll: colour, onclick: caret, onkeyup: (e) => {
    if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") caret();
  } });
  source.value = G.source;
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.examplesTitle), h("div", { class: "seg", id: "examples" }, Object.keys(EXAMPLES).map((k) => h("button", { type: "button", "data-k": `ex-${k}`, onclick: () => write(EXAMPLES[k], k) }, t.examples[k])))),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("div", { class: "editor" }, h("label", { for: "source" }, t.source), h("div", { class: "paper" }, h("pre", { id: "paint", "aria-hidden": "true" }), source)),
        h("div", { class: "seg", id: "views", role: "group", "aria-label": t.viewsTitle }, VIEWS.map((v) => h("button", { type: "button", "data-k": `view-${v}`, onclick: () => {
          show(v);
          refresh();
        } }, t.views[v]))),
        h("canvas", { id: "canvas", role: "img" }), bar, h("p", { class: "say", id: "say" }), hud.el),
      h("div", { class: "column" },
        h("section", { class: "card side", id: "panel-words" }, h("h2", {}, t.wordsTitle), h("p", {}, t.wordsText), h("div", { id: "tokens" })),
        h("section", { class: "card side", id: "panel-tree" }, h("h2", {}, t.treeTitle), h("p", {}, t.treeText), h("div", { id: "part" }),
          ui.check("whole", t.whole, () => G.whole, (v) => {
            G.whole = v;
          })),
        h("section", { class: "card side", id: "panel-out" }, h("h2", {}, t.outTitle), h("pre", { id: "out", tabindex: "0", "aria-label": t.outTitle })),
        h("section", { class: "card side", id: "panel-code" }, h("h2", {}, t.codeTitle), h("p", {}, t.codeText),
          h("div", { id: "codebox", tabindex: "0", role: "region", "aria-label": t.codeTitle }, h("table", {}, h("thead", {}, h("tr", {}, t.columns.map((c) => h("th", { scope: "col" }, c)))), h("tbody", { id: "code" })))),
        h("section", { class: "card side" }, h("h2", {}, t.smallTitle), h("p", {}, t.smallText), ui.check("optimise", t.optimise, () => G.optimise, (v) => {
          G.optimise = v;
          work();
        }), h("p", { id: "saved" })),
        h("section", { class: "card side" }, h("h2", {}, t.goalsTitle), h("ul", { id: "goals" }, GOALS.map((g) => h("li", { id: `goal-${g.id}` }, h("span", { id: `mark-${g.id}`, class: "mark", role: "img" }), h("div", {}, h("strong", {}, t.goals[g.id][0]), h("p", {}, t.goals[g.id][1])))))),
        h("section", { class: "card side" }, h("h2", {}, t.langTitle), h("dl", { id: "words" }, t.lang.flatMap(([code, what]) => [h("dt", {}, h("code", {}, code)), h("dd", {}, what)]))))),
    h("p", { class: "card short" }, t.short),
  );
  painter = makePainter($("canvas"));
  $("canvas").addEventListener("click", (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const what = G.hit(e.clientX - box.left, e.clientY - box.top);
    if (what === null) return;
    if (G.view === "code") G.view = "tree";
    pick(what);
  });
  watch.disconnect();
  watch.observe($("canvas"));
  painter.resize();
  refresh();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
const saved = shell.load("source");
if (saved?.trim()) {
  G.source = saved.slice(0, LONGEST);
  const from = shell.load("from");
  G.from = Object.hasOwn(EXAMPLES, from ?? "") ? from : "sum";
}
work();
G.shown = 0;
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ view: G.view, shown: G.shown, source: G.source, tokens: G.r.tokens.length, nodes: G.r.small ? count(G.r.small) : null, bytes: G.r.code?.bytes.length ?? null, trouble: G.r.trouble?.id ?? null, out: G.machine?.out ?? null, over: G.machine?.over ?? null, steps: G.machine?.steps ?? null, goals: [...G.done], picked: G.picked === null ? null : typeof G.picked === "number" ? G.picked : G.picked.kind, ops: Object.keys(OPS).length }),
};
