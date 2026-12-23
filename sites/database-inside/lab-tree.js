// The B+tree lab: a tree of pages to grow, search and shrink, with every step to look at.
import { createTree, insert, leaves, levels, lookup, range, remove, snapshot, stats, touched } from "./btree.js?v=f84f24b8a6";
import { $, button, h, legend, picker, readoutList, readouts, slider, svg } from "./dom.js?v=f84f24b8a6";
import { bytes, fill, num, percent, plural } from "./format.js?v=f84f24b8a6";
import { KEY_TYPES, shape } from "./levels.js?v=f84f24b8a6";
import { below, makeRandom, shuffled } from "./prng.js?v=f84f24b8a6";
import { treeLayout } from "./tree-layout.js?v=f84f24b8a6";
import { FAN, FILLS, MAX_KEY, defaultState } from "./urlstate.js?v=f84f24b8a6";

export const MAX_KEYS = 500;
const ROWS = Object.freeze([1e3, 1e6, 1e9, 1e12]);
const PLAY_MS = 1100;

/** The keys a tree starts with. */
export function startKeys(kind) {
  if (kind === "few") return shuffled(12, makeRandom(4)).map((k) => k * 10);
  if (kind === "ordered") return Array.from({ length: 40 }, (_, i) => i + 1);
  if (kind === "random") return shuffled(999, makeRandom(8)).slice(0, 60);
  return [];
}
/** Builds the tree of a state: its start and the changes made since. */
export function growTree({ fan, fill: kind, ops }) {
  const tree = createTree(fan);
  for (const key of startKeys(kind)) insert(tree, key);
  for (const [op, key] of ops) (op === "i" ? insert : remove)(tree, key);
  return tree;
}

export function treeLab(ctx) {
  let state = defaultState("tree");
  let tree = growTree(state);
  let last = null; // the operation shown: { text, events, frames, at }
  let selected = null;
  let random = makeRandom(77);
  let sizes = { rows: 1e9, type: "bigint" };
  let inputs = { key: 42, from: 30, to: 80 };
  let timer = null;

  const w = () => ctx.t.tree;
  const n = (value, decimals = 0) => num(value, ctx.lang, decimals);

  function begin(kind, key, action) {
    stop();
    const events = [];
    const frames = [];
    const answer = action((event) => {
      events.push(event);
      frames.push(snapshot(tree));
    });
    const { read, written } = touched(events);
    last = { kind, key, answer, events, frames, at: events.length - 1, read: read.length, written: written.length };
    selected = null;
    ctx.report("tree", { levels: levels(tree).length, events: events.map((e) => e.type) });
    show();
    ctx.say(resultText());
  }
  function change(op, key) {
    if (op === "i" && tree.size >= MAX_KEYS) return ctx.say(note(fill(w().full, { n: MAX_KEYS })));
    begin(op === "i" ? "insert" : "remove", key, (emit) => (op === "i" ? insert : remove)(tree, key, emit));
    if (last.answer) state.ops = [...state.ops, [op, key]];
    return ctx.changed();
  }
  const note = (text) => {
    $("tree-result").textContent = text;
    return text;
  };
  function readKey(id) {
    const value = Number($(id).value);
    if (Number.isInteger(value) && value >= 1 && value <= MAX_KEY && $(id).value !== "") return value;
    note(fill(w().badKey, { max: MAX_KEY }));
    ctx.say(fill(w().badKey, { max: MAX_KEY }));
    $(id).focus();
    return null;
  }
  const withKey = (action) => () => {
    const key = readKey("tree-key");
    if (key !== null) action(key);
  };
  function addMany(count) {
    let key = null;
    for (let i = 0; i < count && tree.size < MAX_KEYS; i += 1) {
      do key = 1 + below(random, 999); while (lookup(tree, key));
      if (i < count - 1 && tree.size < MAX_KEYS - 1) {
        insert(tree, key);
        state.ops.push(["i", key]);
        ctx.report("tree", { levels: levels(tree).length, events: [] });
      }
    }
    if (key === null) return ctx.say(note(fill(w().full, { n: MAX_KEYS })));
    return change("i", key);
  }
  function restart(next = {}) {
    stop();
    state = { ...state, ops: [], ...next };
    tree = growTree(state);
    last = null;
    selected = null;
    random = makeRandom(77);
    show();
    ctx.changed();
  }

  // --- Words -------------------------------------------------------------------------------------------------
  function resultText() {
    if (!last) return w().ready;
    const { kind, key, answer, read, written } = last;
    const all = leaves(tree).length;
    if (kind === "range") return fill(w().ranged, { from: key[0], to: key[1], n: n(answer.length), read: n(read), all: n(all) });
    const pages = `${n(read)} ${plural(read, w().pages)}`;
    const wrote = `${n(written)} ${plural(written, w().pages)}`;
    if (kind === "lookup") return `${fill(answer ? w().found : w().notFound, { key })} ${fill(w().cost, { pages, all: `${n(all)} ${plural(all, w().leafPages)}` })}`;
    if (!answer) return `${fill(kind === "insert" ? w().exists : w().notFound, { key })} ${fill(w().readOnly, { pages })}`;
    return `${fill(kind === "insert" ? w().inserted : w().removed, { key })} ${fill(w().costWrite, { pages, wrote })}`;
  }
  /** One step in words. */
  function stepText(event) {
    const s = w().steps;
    const list = (keys) => (keys.length ? keys.join(", ") : w().none);
    switch (event.type) {
      case "read":
        return event.to === null ? fill(s.readLeaf, { page: event.page }) : fill(s.read, { page: event.page, to: event.to });
      case "take":
        return fill(s.take, { page: event.page, keys: list(event.keys) });
      case "next":
        return fill(s.next, { page: event.page, from: event.from });
      case "split":
        return fill(event.leaf ? s.splitLeaf : s.splitInner, event);
      case "newRoot":
        return fill(event.gone ? s.lessRoot : s.newRoot, event);
      default:
        return fill(s[event.type], event);
    }
  }

  // --- The picture ---------------------------------------------------------------------------------------------
  const rowsNow = () => (last && last.at < last.frames.length ? last.frames[last.at] : snapshot(tree));

  function draw() {
    const rows = rowsNow();
    const plan = treeLayout(rows, state.fan);
    const shown = last ? last.events.slice(0, last.at + 1) : [];
    const { read, written } = touched(shown);
    const now = shown.at(-1)?.page;
    const paths = new Set(shown.filter((e) => e.type === "read" && e.to !== null).map((e) => `${e.page}>${e.to}`));
    const boxes = new Map(plan.boxes.map((box) => [box.id, box]));
    const lines = [];
    for (const box of plan.boxes) {
      box.children?.forEach((id, i) => {
        const child = boxes.get(id);
        const x = child.x + child.width / 2;
        lines.push(svg("path", { class: `edge${paths.has(`${box.id}>${id}`) ? " on" : ""}`, d: `M${box.slots[i]} ${box.y + box.height} C${box.slots[i]} ${box.y + box.height + 16} ${x} ${child.y - 16} ${x} ${child.y}` }));
      });
      const next = box.next === null ? null : boxes.get(box.next);
      if (next && !plan.small) lines.push(svg("path", { class: "link", d: `M${box.x + box.width} ${box.y + box.height / 2} H${next.x}` }));
    }
    const nodes = plan.boxes.map((box) => {
      const kind = ["page", box.leaf ? "leaf" : "inner", read.includes(box.id) ? "read" : "", written.includes(box.id) ? "wrote" : "", box.id === now ? "now" : "", box.id === selected ? "selected" : ""].filter(Boolean).join(" ");
      const g = svg("g", { class: kind, "data-page": box.id });
      g.append(svg("rect", { class: "box", x: box.x, y: box.y, width: box.width, height: box.height, rx: plan.small ? 2 : 5 }));
      if (plan.small) g.append(svg("rect", { class: "level", x: box.x + 2, y: box.y + 2 + (box.height - 4) * (1 - box.fill), width: box.width - 4, height: (box.height - 4) * box.fill }));
      else {
        box.keys.forEach((key, i) => {
          if (i) g.append(svg("line", { class: "cut", x1: box.x + plan.pad + i * plan.cell, x2: box.x + plan.pad + i * plan.cell, y1: box.y + 5, y2: box.y + box.height - 5 }));
          g.append(svg("text", { class: last && key === last.key && box.leaf ? "key mark" : "key", x: box.x + plan.pad + (i + 0.5) * plan.cell, y: box.y + box.height / 2 + 5, "text-anchor": "middle", text: String(key) }));
        });
        if (!box.keys.length) g.append(svg("text", { class: "key", x: box.x + box.width / 2, y: box.y + box.height / 2 + 5, "text-anchor": "middle", text: "–" }));
      }
      return g;
    });
    const view = $("tree-view");
    const picture = svg("svg", { width: Math.ceil(plan.width), height: Math.ceil(plan.height), viewBox: `0 0 ${Math.ceil(plan.width)} ${Math.ceil(plan.height)}`, "aria-hidden": "true", focusable: "false" }, ...lines, ...nodes);
    view.replaceChildren(picture);
    const target = boxes.get(selected ?? now ?? rows[0][0].id);
    if (target) {
      view.scrollLeft = target.x + target.width / 2 - view.clientWidth / 2;
      if (target.y + target.height > view.scrollTop + view.clientHeight || target.y < view.scrollTop) view.scrollTop = Math.max(0, target.y - view.clientHeight / 2);
    }
    const s = stats(tree);
    view.setAttribute("aria-label", fill(w().viewLabel, { keys: n(s.keys), levels: s.levels, leaves: n(s.leaves) }));
    $("tree-small").hidden = !plan.small;
  }
  function pageText(id) {
    const rows = rowsNow();
    const level = rows.findIndex((row) => row.some((page) => page.id === id));
    const page = rows[level]?.find((x) => x.id === id);
    if (!page) return "";
    const most = page.leaf ? state.fan - 1 : state.fan;
    const text = page.leaf
      ? fill(w().leafInfo, { id, keys: page.keys.join(", ") || w().none, n: page.keys.length, most, next: page.next === null ? w().lastPage : fill(w().nextPage, { next: page.next }) })
      : fill(w().innerInfo, { id, keys: page.keys.join(", "), n: page.children.length, most });
    return `${text} ${fill(w().levelInfo, { level: level + 1, of: rows.length })}`;
  }
  function select(id) {
    selected = id;
    $("tree-page").textContent = pageText(id);
    draw();
  }
  function moveSelection(dx, dy) {
    const rows = rowsNow();
    let level = rows.findIndex((row) => row.some((page) => page.id === selected));
    if (level < 0) return select(rows[0][0].id);
    let at = rows[level].findIndex((page) => page.id === selected);
    if (dx) at = Math.min(rows[level].length - 1, Math.max(0, at + dx));
    else if (dy > 0 && level < rows.length - 1) {
      at = rows[level + 1].findIndex((page) => page.id === rows[level][at].children[0]);
      level += 1;
    } else if (dy < 0 && level > 0) {
      at = rows[level - 1].findIndex((page) => page.children.includes(selected));
      level -= 1;
    }
    return select(rows[level][at].id);
  }

  function showSteps() {
    const events = last?.events ?? [];
    $("tree-steps").replaceChildren(...events.map((event, i) => h("li", { class: i === last.at ? "now" : i < last.at ? "past" : "later", text: stepText(event), attrs: i === last.at ? { "aria-current": "step" } : {} })));
    const box = $("tree-steps");
    const current = box.querySelector(".now");
    if (current) box.scrollTop = current.offsetTop - box.clientHeight / 2;
    $("tree-back").disabled = !last || last.at === 0;
    $("tree-forward").disabled = !last || last.at >= events.length - 1;
    $("tree-play").disabled = !last || events.length < 2;
    $("tree-play").textContent = timer === null ? w().play : w().pause;
    $("tree-at").textContent = last ? fill(w().stepOf, { n: last.at + 1, of: events.length }) : "";
  }
  function goTo(at) {
    last.at = Math.min(last.events.length - 1, Math.max(0, at));
    selected = null;
    showSteps();
    draw();
  }
  function stop() {
    window.clearInterval(timer);
    timer = null;
  }
  function play() {
    if (timer !== null) {
      stop();
      showSteps();
      return;
    }
    if (last.at >= last.events.length - 1) goTo(0);
    timer = window.setInterval(() => {
      if (last.at >= last.events.length - 1) {
        stop();
        showSteps();
      } else goTo(last.at + 1);
    }, PLAY_MS);
    showSteps();
  }

  function show() {
    const s = stats(tree);
    note(resultText());
    $("tree-page").textContent = selected === null ? w().pickPage : pageText(selected);
    readouts("tree-facts", { keys: n(s.keys), levels: n(s.levels), leaves: n(s.leaves), pages: n(s.pages), fill: percent(s.fill, ctx.lang), splits: n(tree.splits) });
    showSteps();
    draw();
  }
  function showSizes() {
    const plan = shape(sizes.rows, KEY_TYPES[sizes.type]);
    $("levels-answer").textContent = fill(w().sizeAnswer, { levels: plan.levels, leaves: n(plan.pages[0]), perLeaf: n(plan.perLeaf), perInner: n(plan.perInner), size: bytes(plan.bytes, ctx.lang), last: n(plan.pages.at(-2) ?? 1) });
  }

  function build() {
    const t = w();
    const number = (id, label, value) => {
      const input = h("input", { type: "number", id, min: "1", max: String(MAX_KEY), step: "1", value: String(value), attrs: { inputmode: "numeric" } });
      input.addEventListener("input", () => (inputs = { ...inputs, [id.slice(5)]: input.value }));
      return h("label", { class: "field tight", htmlFor: id }, h("span", { text: label }), " ", input);
    };
    const view = h("div", { class: "view tree-view", id: "tree-view", tabIndex: 0, attrs: { role: "application", "aria-label": "", "aria-describedby": "tree-help" } });
    view.addEventListener("click", (event) => {
      const g = event.target.closest?.("[data-page]");
      if (g) select(Number(g.dataset.page));
    });
    view.addEventListener("keydown", (event) => {
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      moveSelection(...move);
    });
    const key = number("tree-key", t.key, inputs.key);
    key.querySelector("input").addEventListener("keydown", (event) => {
      if (event.key === "Enter") withKey((k) => change("i", k))();
    });
    return h("div", {},
      h("div", { class: "lab-core" },
        h("div", { class: "stage" }, view,
          legend([["read", t.legendRead], ["wrote", t.legendWrote]]),
          h("span", { id: "tree-help", hidden: true, text: t.help })),
        h("div", { class: "controls" },
          h("div", { class: "row" }, key,
            button(t.insert, withKey((k) => change("i", k)), { id: "tree-insert", class: "btn primary" }),
            button(t.remove, withKey((k) => change("d", k)), { id: "tree-remove" }),
            button(t.lookup, withKey((k) => begin("lookup", k, (emit) => lookup(tree, k, emit))), { id: "tree-lookup" })),
          h("div", { class: "row" }, number("tree-from", t.from, inputs.from), number("tree-to", t.to, inputs.to),
            button(t.range, () => {
              const from = readKey("tree-from");
              const to = from === null ? null : readKey("tree-to");
              if (to !== null) begin("range", [Math.min(from, to), Math.max(from, to)], (emit) => range(tree, Math.min(from, to), Math.max(from, to), emit));
            }, { id: "tree-range" })),
          slider("tree-fan", (v) => fill(t.fan, { n: v, keys: v - 1 }), { min: FAN[0], max: FAN[1], value: state.fan }, (v) => restart({ fan: v })),
          h("div", { class: "row" },
            picker("tree-fill", t.start, FILLS.map((id) => [id, t.fills[id]]), state.fill, (id) => restart({ fill: id })),
            button(t.addMany, () => addMany(10), { id: "tree-many" }),
            button(t.restart, () => restart(), { id: "tree-reset" })))),
      h("p", { class: "result", id: "tree-result" }),
      h("p", { class: "note", id: "tree-small", hidden: true, text: t.small }),
      h("div", { class: "two" },
        h("section", { class: "card", attrs: { "aria-labelledby": "tree-steps-title" } },
          h("h3", { id: "tree-steps-title", text: t.stepsTitle }),
          h("div", { class: "row" },
            button("‹", () => goTo(last.at - 1), { id: "tree-back", class: "btn square", ariaLabel: t.back }),
            button(t.play, play, { id: "tree-play" }),
            button("›", () => goTo(last.at + 1), { id: "tree-forward", class: "btn square", ariaLabel: t.forward }),
            h("span", { id: "tree-at" })),
          h("ol", { class: "steps", id: "tree-steps", tabIndex: 0, attrs: { "aria-label": t.stepsTitle } })),
        h("section", { class: "card" },
          h("h3", { text: t.factsTitle }),
          readoutList("tree-facts", t.facts),
          h("p", { class: "info", id: "tree-page", attrs: { role: "status" } }))),
      h("section", { class: "card", id: "levels" },
        h("h3", { text: t.sizeTitle }),
        h("div", { class: "row" },
          picker("levels-rows", t.sizeRows, ROWS.map((v) => [String(v), n(v)]), String(sizes.rows), (v) => {
            sizes.rows = Number(v);
            showSizes();
          }),
          picker("levels-type", t.sizeType, Object.keys(KEY_TYPES).map((id) => [id, t.types[id]]), sizes.type, (v) => {
            sizes.type = v;
            showSizes();
          })),
        h("p", { id: "levels-answer", attrs: { role: "status" } }),
        h("p", { class: "note", text: t.sizeNote })),
      h("div", { class: "real" }, h("h3", { text: ctx.t.realTitle }), h("ul", {}, ...t.real.map((text) => h("li", { text })))));
  }

  return {
    build,
    show() {
      show();
      showSizes();
    },
    open(next) {
      stop();
      state = { ...defaultState("tree"), ...next };
      tree = growTree(state);
      last = null;
      selected = null;
      random = makeRandom(77 + state.ops.length);
    },
    state: () => state,
    stop,
    resize: draw,
  };
}
