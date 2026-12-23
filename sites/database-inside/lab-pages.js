// The storage lab: rows in the pages of a table, a buffer pool, and what the order of keys does.
import { $, button, h, legend, picker, readoutList, readouts, slider, svg, table } from "./dom.js?v=f84f24b8a6";
import { bytes, fill, num, percent } from "./format.js?v=f84f24b8a6";
import { KEYS, KEY_ORDERS, growth } from "./keys.js?v=f84f24b8a6";
import { MAX_NOTE, PAGE_SIZE, createHeap, deleteRow, freeBytes, insertRow, rowSize, usage, vacuumHeap } from "./pages.js?v=f84f24b8a6";
import { POLICIES, TABLE_PAGES, WORKLOADS, createPool, hitRate, rate, request, workload } from "./pool.js?v=f84f24b8a6";
import { makeRandom } from "./prng.js?v=f84f24b8a6";
import { INNODB_KEYS, PG_KEYS } from "./recorded.js?v=f84f24b8a6";
import { FILL_FACTORS, defaultState } from "./urlstate.js?v=f84f24b8a6";

const MAX_PAGES = 6;
const MAX_ROWS = 400;
const START_NOTES = Object.freeze([120, 700, 40, 1500, 300, 90, 2600, 400]);
const REQUESTS = 2000;
const POOL_SIZES = Object.freeze([5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100]);
const LENGTHS = Object.freeze([0, 20, 50, 100, 126, 127, 200, 300, 500, 800, 1000, 1500, 1990, 2000, 2500, 4000, 8000, 20_000, MAX_NOTE]);

export function pagesLab(ctx) {
  let state = defaultState("pages");
  let heap = startHeap(state.fillFactor);
  let page = 0;
  let length = 8; // index into LENGTHS
  let message = null;
  let requests = [];
  let pool = null;
  let at = 0;
  let lastAsk = null;
  let keyRows = null;

  const w = () => ctx.t.pages;
  const n = (value, decimals = 0) => num(value, ctx.lang, decimals);

  function startHeap(fillFactor) {
    const fresh = createHeap({ fillFactor });
    for (const note of START_NOTES) insertRow(fresh, note);
    return fresh;
  }
  function restart(next = {}) {
    state = { ...state, ...next };
    heap = startHeap(state.fillFactor);
    page = 0;
    message = null;
    showHeap();
    ctx.changed();
  }
  const tell = (text) => {
    message = text;
    showHeap();
    ctx.say(text);
  };
  function add(count) {
    let result = null;
    let added = 0;
    const rows = heap.pages.reduce((sum, p) => sum + p.items.filter(Boolean).length, 0);
    for (; added < count && rows + added < MAX_ROWS; added += 1) {
      const next = insertRow(heap, LENGTHS[length], MAX_PAGES);
      if (!next) break;
      result = next;
    }
    if (!result) return tell(fill(w().full, { pages: MAX_PAGES, rows: MAX_ROWS }));
    page = result.page;
    const item = heap.pages[page].items[result.slot];
    const place = `(${page},${result.slot + 1})`;
    const lead = added > 1 ? fill(w().addedMany, { n: added, place }) : fill(w().added, { place, offset: n(item.offset), length: n(item.length) });
    return tell(result.chunks ? `${lead} ${fill(w().toast, { n: n(LENGTHS[length]), chunks: result.chunks })}` : lead);
  }
  function erase() {
    const value = $("heap-row").value;
    if (!value) return;
    const slot = Number(value);
    deleteRow(heap, page, slot);
    tell(fill(w().deleted, { place: `(${page},${slot + 1})` }));
  }
  function eraseHalf() {
    let count = 0;
    heap.pages.forEach((p, i) => p.items.forEach((item, slot) => {
      if (item && !item.dead && slot % 2 === 0 && deleteRow(heap, i, slot)) count += 1;
    }));
    tell(fill(w().deletedMany, { n: count }));
  }
  function vacuum() {
    const before = heap.pages.length;
    const removed = vacuumHeap(heap);
    page = Math.min(page, heap.pages.length - 1);
    tell(removed ? `${fill(w().vacuumed, { n: removed })} ${heap.pages.length < before ? fill(w().shorter, { n: before - heap.pages.length }) : w().sameSize}` : w().vacuumNothing);
  }

  function strip(p, i) {
    const parts = [svg("rect", { class: "part-header", x: 0, y: 0, width: 24, height: 100 }), svg("rect", { class: "part-pointers", x: 24, y: 0, width: Math.max(0, p.lower - 24), height: 100 })];
    p.items.forEach((item, slot) => {
      if (!item) return;
      const size = Math.ceil(item.length / 8) * 8;
      parts.push(svg("rect", { class: `part-row${item.dead ? " dead" : slot % 2 ? " odd" : ""}`, x: item.offset, y: 0, width: size, height: 100 }));
      if (item.dead) parts.push(svg("path", { class: "part-cross", d: `M${item.offset} 0 L${item.offset + size} 100 M${item.offset + size} 0 L${item.offset} 100` }));
    });
    const u = usage(p);
    const label = fill(w().pageLabel, { page: i, live: u.live, dead: u.gone, free: n(freeBytes(p)) });
    const el = button("", () => {
      page = i;
      showHeap();
      $(`heap-page-${i}`).focus();
    }, { class: "btn strip", id: `heap-page-${i}`, ariaPressed: String(i === page), ariaLabel: label });
    el.append(h("span", { class: "strip-name", text: fill(w().pageName, { page: i }), attrs: { "aria-hidden": "true" } }), svg("svg", { viewBox: `0 0 ${PAGE_SIZE} 100`, preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" }, ...parts));
    return el;
  }
  function showHeap() {
    const p = heap.pages[page];
    const u = usage(p);
    $("heap-pages").replaceChildren(...heap.pages.map(strip));
    $("heap-result").textContent = message ?? w().ready;
    readouts("heap-facts", { pages: n(heap.pages.length), live: n(u.live), dead: n(u.gone), rows: bytes(u.rows, ctx.lang), pointers: bytes(u.pointers + u.header, ctx.lang), free: bytes(u.free, ctx.lang) });
    const rows = p.items.map((item, slot) => ({ item, slot })).filter(({ item }) => item && !item.dead);
    const chosen = $("heap-row").value;
    $("heap-row").replaceChildren(...rows.map(({ item, slot }) => h("option", { value: String(slot), text: fill(w().rowName, { place: `(${page},${slot + 1})`, length: n(item.length) }) })));
    if (rows.some(({ slot }) => String(slot) === chosen)) $("heap-row").value = chosen;
    $("heap-delete").disabled = !rows.length;
    $("heap-table").replaceChildren(table(fill(w().tableCaption, { page }), w().tableHeads, p.items.slice(0, 60).map((item, slot) => [slot + 1, item ? n(item.offset) : "–", item ? n(item.length) : "–", item ? (item.dead ? w().stateDead : item.chunks ? fill(w().stateToast, { n: item.chunks }) : w().stateLive) : w().stateFree])));
  }
  const lengthText = (i) => {
    const size = rowSize(LENGTHS[i]);
    return fill(size.chunks ? w().lengthToast : w().length, { n: n(LENGTHS[i]), bytes: n(size.length), chunks: size.chunks });
  };

  // --- Buffer pool ----------------------------------------------------------------------------------------------
  function resetPool(next = {}) {
    state = { ...state, ...next };
    pool = createPool(state.policy, state.frames);
    requests = workload(state.work, REQUESTS, makeRandom(5));
    at = 0;
    lastAsk = null;
  }
  function ask(count) {
    for (let i = 0; i < count && at < REQUESTS; i += 1) {
      lastAsk = { page: requests[at], ...request(pool, requests[at]) };
      at += 1;
    }
    showPool();
    ctx.report("pages", { rate: hitRate(pool), requests: at, frames: state.frames });
    ctx.say(poolText());
  }
  function poolText() {
    if (!lastAsk) return w().poolReady;
    const what = fill(lastAsk.hit ? w().hit : lastAsk.out === null ? w().missFree : w().miss, { page: lastAsk.page, out: lastAsk.out });
    return `${fill(w().asked, { n: n(at) })} ${what}`;
  }
  function showPool() {
    $("pool-frames").replaceChildren(...pool.frames.map((frame, i) => h("li", { class: `frame${lastAsk?.frame === i ? (lastAsk.hit ? " hit" : " miss") : ""}${frame ? "" : " empty"}${pool.policy === "clock" && pool.hand === i ? " hand" : ""}` }, h("span", { text: frame ? String(frame.page) : "·" }), pool.policy === "clock" && frame ? h("small", { text: String(frame.count) }) : null)));
    $("pool-result").textContent = poolText();
    $("pool-rate").textContent = fill(w().rate, { rate: percent(hitRate(pool), ctx.lang, 1), hits: n(pool.hits), reads: n(pool.reads) });
    for (const id of ["pool-one", "pool-many", "pool-all"]) $(id).disabled = at >= REQUESTS;
    $("pool-clock-note").hidden = state.policy !== "clock";
  }
  function showChart() {
    const lines = Object.fromEntries(POLICIES.map((policy) => [policy, POOL_SIZES.map((size) => rate(policy, size, requests))]));
    const [width, height, left, bottom] = [320, 170, 40, 26];
    const x = (size) => left + (size / TABLE_PAGES) * (width - left - 12);
    const y = (value) => 8 + (1 - value) * (height - bottom - 8);
    const chart = svg("svg", { class: "chart", viewBox: `0 0 ${width} ${height}`, role: "img", "aria-labelledby": "pool-chart-title" });
    for (const v of [0, 0.5, 1]) chart.append(svg("line", { class: "grid", x1: left, x2: width - 12, y1: y(v), y2: y(v) }), svg("text", { class: "tick", x: left - 5, y: y(v) + 4, "text-anchor": "end", text: percent(v, ctx.lang) }));
    for (const size of [0, 25, 50, 75, 100]) chart.append(svg("text", { class: "tick", x: x(size), y: height - 10, "text-anchor": "middle", text: String(size) }));
    chart.append(svg("line", { class: "here", x1: x(state.frames), x2: x(state.frames), y1: y(1), y2: y(0) }));
    for (const policy of POLICIES) {
      chart.append(svg("polyline", { class: `line ${policy}`, points: POOL_SIZES.map((size, i) => `${x(size).toFixed(1)},${y(lines[policy][i]).toFixed(1)}`).join(" ") }));
      POOL_SIZES.forEach((size, i) => chart.append(policy === "lru" ? svg("circle", { class: "dot lru", cx: x(size), cy: y(lines[policy][i]), r: 3 }) : svg("rect", { class: "dot clock", x: x(size) - 2.5, y: y(lines[policy][i]) - 2.5, width: 5, height: 5 })));
    }
    $("pool-chart").replaceChildren(chart);
    $("pool-table").replaceChildren(table(w().chartCaption, [w().frames, w().policies.lru, w().policies.clock], POOL_SIZES.map((size, i) => [size, percent(lines.lru[i], ctx.lang), percent(lines.clock[i], ctx.lang)])));
  }

  function showKeys() {
    keyRows ??= KEY_ORDERS.map((kind) => growth(kind));
    $("keys-table").replaceChildren(table(fill(w().keysCaption, { n: n(KEYS) }), w().keysHeads, keyRows.map((row) => [w().keyNames[row.kind], n(row.leaves), percent(row.fill, ctx.lang), n(row.splits), percent(row.hits, ctx.lang, 1), n(row.reads)])));
    $("keys-real").replaceChildren(table(w().keysRealCaption, w().keysRealHeads, PG_KEYS.map((row) => [`${w().keyNames[row.keys]} (${row.bytes} B)`, n(row.leaves), percent(row.full / 100, ctx.lang), bytes(row.wal, ctx.lang)])));
  }

  function build() {
    const t = w();
    const wrap = (id, label) => h("div", { class: "table-wrap", id, tabIndex: 0, attrs: { role: "region", "aria-label": label } });
    return h("div", {},
      h("div", { class: "lab-core" },
        h("div", { class: "stage" },
          h("div", { class: "view heap-view", id: "heap-pages", attrs: { role: "group", "aria-label": t.pagesLabel } }),
          legend(["header", "pointers", "row", "dead", "free"].map((id) => [`part-${id}`, t.parts[id]]))),
        h("div", { class: "controls" },
          slider("heap-length", lengthText, { min: 0, max: LENGTHS.length - 1, value: length }, (v) => (length = v)),
          h("div", { class: "row" }, button(t.add, () => add(1), { id: "heap-add", class: "btn primary" }), button(t.addTen, () => add(10), { id: "heap-add-ten" }), button("VACUUM", vacuum, { id: "heap-vacuum" })),
          h("div", { class: "row" }, h("label", { class: "field", htmlFor: "heap-row" }, h("span", { text: t.row }), " ", h("select", { id: "heap-row" })), button(t.erase, erase, { id: "heap-delete" }), button(t.eraseHalf, eraseHalf, { id: "heap-half" })),
          h("div", { class: "row" },
            picker("heap-fill", t.fillFactor, FILL_FACTORS.map((v) => [String(v), percent(v / 100, ctx.lang)]), String(state.fillFactor), (v) => restart({ fillFactor: Number(v) })),
            button(t.restart, () => restart(), { id: "heap-reset" })))),
      h("p", { class: "result", id: "heap-result" }),
      h("div", { class: "two" },
        h("section", { class: "card" }, h("h3", { text: t.factsTitle }), readoutList("heap-facts", t.facts), h("p", { class: "note", text: t.model })),
        h("section", { class: "card" }, h("h3", { text: t.tableTitle }), wrap("heap-table", t.tableTitle))),
      h("section", { class: "part", id: "pool", attrs: { "aria-labelledby": "pool-title" } },
        h("h3", { id: "pool-title", text: t.poolTitle }),
        h("p", { text: t.poolIntro }),
        h("div", { class: "two" },
          h("div", { class: "card" },
            h("div", { class: "row" },
              picker("pool-work", t.work, WORKLOADS.map((id) => [id, t.works[id]]), state.work, (id) => openPool({ work: id })),
              picker("pool-policy", t.policy, POLICIES.map((id) => [id, t.policies[id]]), state.policy, (id) => openPool({ policy: id }))),
            slider("pool-size", (v) => fill(t.poolSize, { n: v }), { min: 2, max: TABLE_PAGES, value: Math.max(2, state.frames) }, (v) => openPool({ frames: v })),
            h("div", { class: "row" }, button(t.one, () => ask(1), { id: "pool-one", class: "btn primary" }), button(t.many, () => ask(50), { id: "pool-many" }), button(t.all, () => ask(REQUESTS), { id: "pool-all" }), button(t.restart, () => openPool({}), { id: "pool-reset" })),
            h("p", { class: "result", id: "pool-result" }),
            h("p", { id: "pool-rate" }),
            h("ul", { class: "frames", id: "pool-frames", tabIndex: 0, attrs: { "aria-label": t.framesLabel } }),
            h("p", { class: "note", id: "pool-clock-note", text: t.clockNote })),
          h("figure", { class: "card" },
            h("figcaption", { id: "pool-chart-title", text: t.chartTitle }),
            legend(POLICIES.map((id) => [id, t.policies[id]])),
            h("div", { id: "pool-chart" }),
            h("p", { class: "note", text: t.chartAxis }),
            h("details", {}, h("summary", { text: ctx.t.asTable }), wrap("pool-table", t.chartTitle))))),
      h("section", { class: "part", id: "keys", attrs: { "aria-labelledby": "keys-title" } },
        h("h3", { id: "keys-title", text: t.keysTitle }),
        h("p", { text: t.keysIntro }),
        wrap("keys-table", t.keysTitle),
        h("p", { class: "note", text: t.keysModel }),
        wrap("keys-real", t.keysRealCaption),
        h("p", { class: "note", text: fill(t.keysInnodb, { rows: n(INNODB_KEYS.rows), sequence: n(INNODB_KEYS.sequence), random: n(INNODB_KEYS.random) }) })),
      h("div", { class: "real" }, h("h3", { text: ctx.t.realTitle }), h("ul", {}, ...t.real.map((text) => h("li", { text })))));
  }
  function openPool(next) {
    resetPool(next);
    showPool();
    showChart();
    ctx.changed();
  }
  resetPool();

  return {
    build,
    show() {
      showHeap();
      showPool();
      showChart();
      showKeys();
    },
    open(next) {
      state = { ...defaultState("pages"), ...next };
      heap = startHeap(state.fillFactor);
      page = 0;
      message = null;
      resetPool();
    },
    state: () => state,
    stop() {},
    resize() {},
  };
}
