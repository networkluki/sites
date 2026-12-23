// Three structures for the same job: an LSM tree to fill by hand, and a count against the others.
import { measure } from "./compare.js?v=f84f24b8a6";
import { $, button, h, picker, table } from "./dom.js?v=f84f24b8a6";
import { fill, num, percent } from "./format.js?v=f84f24b8a6";
import { BITS_PER_KEY, createLsm, falseRate, get, put, remove, tablesOf, writeAmplification } from "./lsm.js?v=f84f24b8a6";
import { below, makeRandom } from "./prng.js?v=f84f24b8a6";
import { COMPARE_SIZES, MAX_OPS, defaultState } from "./urlstate.js?v=f84f24b8a6";

const MEMORY = 4;
const FAN = 3;
const START = Object.freeze([40, 12, 77, 25, 63, 8, 51, 90, 33, 70]);

export function compareLab(ctx) {
  let state = defaultState("compare");
  let lsm = grow();
  let random = makeRandom(21);
  let message = null;
  let path = null; // the tables a look-up went through
  const measured = new Map();
  const w = () => ctx.t.compare;
  const n = (value, decimals = 0) => num(value, ctx.lang, decimals);

  function grow() {
    const fresh = createLsm({ memory: MEMORY, fan: FAN });
    for (const key of START) put(fresh, key, key);
    for (const [op, key] of state.ops) (op === "p" ? put : remove)(fresh, key, key);
    return fresh;
  }
  function tell(text) {
    message = text;
    show();
    ctx.say(text);
  }
  function readKey() {
    const value = Number($("lsm-key").value);
    if ($("lsm-key").value !== "" && Number.isInteger(value) && value >= 1 && value <= 999) return value;
    tell(w().badKey);
    $("lsm-key").focus();
    return null;
  }
  const withKey = (action) => () => {
    const key = readKey();
    if (key !== null) action(key);
  };
  function write(op, key) {
    if (state.ops.length >= MAX_OPS) return tell(fill(w().full, { n: MAX_OPS }));
    const events = op === "p" ? put(lsm, key, key) : remove(lsm, key);
    state.ops = [...state.ops, [op, key]];
    path = null;
    tell(events.map((e) => fill(e.type === "put" ? (e.gone ? w().events.gone : w().events.put) : w().events[e.type], { ...e, tables: e.tables?.map((x) => `S${x}`).join(", "), next: (e.level ?? 0) + 2, level: (e.level ?? 0) + 1 })).join(" "));
    ctx.changed();
  }
  function find(key) {
    const result = get(lsm, key);
    path = new Map(result.steps.map((s) => [s.table, s]));
    tell(`${fill(result.found ? w().found : w().missing, { key })} ${fill(w().searched, { reads: result.reads, skipped: result.steps.filter((s) => s.bloom === false).length })}`);
  }

  function show() {
    const t = w();
    const keysOf = (entries) => entries.map(([key, value]) => h("li", { class: value === null ? "gone" : "", text: value === null ? `✗ ${key}` : String(key) }));
    const step = (id) => (path?.has(id) ? (path.get(id).hit ? " hit" : path.get(id).bloom === false ? " skipped" : " looked") : "");
    const word = (id) => (path?.has(id) ? ` ${path.get(id).hit ? t.stepHit : path.get(id).bloom === false ? t.stepSkip : t.stepLook}` : "");
    const levelsShown = Math.max(2, lsm.levels.length);
    $("lsm-view").replaceChildren(
      h("section", { class: `lsm-level memory${step(null)}` }, h("h3", {}, t.memory, h("small", { text: ` ${lsm.mem.size}/${MEMORY}${word(null)}` })), h("ul", { class: "keys" }, ...(lsm.mem.size ? keysOf([...lsm.mem].sort((a, b) => a[0] - b[0])) : [h("li", { class: "nothing", text: t.nothing })]))),
      ...Array.from({ length: levelsShown }, (_, level) => h("section", { class: "lsm-level" },
        h("h3", { text: fill(t.levelName, { level: level + 1 }) }),
        h("div", { class: "tables" }, ...(lsm.levels[level]?.length ? lsm.levels[level].map((one) => h("div", { class: `sstable${step(one.id)}` }, h("b", {}, `S${one.id}`, h("small", { text: word(one.id) })), h("ul", { class: "keys" }, ...keysOf(one.entries)))) : [h("span", { class: "nothing", text: t.nothing })])))));
    $("lsm-result").textContent = message ?? t.ready;
    $("lsm-facts").textContent = fill(t.factsText, { puts: n(lsm.puts), written: n(lsm.written), times: n(writeAmplification(lsm), 1), tables: tablesOf(lsm).length, bits: BITS_PER_KEY, wrong: percent(falseRate(), ctx.lang, 1) });
    showTable();
  }
  function showTable() {
    const t = w();
    if (!measured.has(state.size)) measured.set(state.size, measure(state.size));
    const m = measured.get(state.size);
    const row = (key, decimals) => [t.rows[key], ...["tree", "hash", "lsm"].map((id) => n(m[id][key], decimals))];
    $("compare-table").replaceChildren(table(fill(t.caption, { n: n(state.size), span: m.span }), t.heads, [row("point", 2), row("missing", 2), row("range", 0), row("write", 2), row("pages", 0)]));
  }

  function build() {
    const t = w();
    const input = h("input", { type: "number", id: "lsm-key", min: "1", max: "999", step: "1", value: "42", attrs: { inputmode: "numeric" } });
    return h("div", {},
      h("div", { class: "lab-core" },
        h("div", { class: "stage" }, h("div", { class: "view lsm-view", id: "lsm-view", tabIndex: 0, attrs: { role: "region", "aria-label": t.viewLabel } })),
        h("div", { class: "controls" },
          h("div", { class: "row" }, h("label", { class: "field tight", htmlFor: "lsm-key" }, h("span", { text: t.key }), " ", input), button(t.put, withKey((key) => write("p", key)), { id: "lsm-put", class: "btn primary" }), button(t.remove, withKey((key) => write("x", key)), { id: "lsm-remove" }), button(t.get, withKey(find), { id: "lsm-get" })),
          h("div", { class: "row" }, button(t.random, () => write("p", 1 + below(random, 99)), { id: "lsm-random" }), button(t.restart, () => {
            state.ops = [];
            lsm = grow();
            path = null;
            message = null;
            random = makeRandom(21);
            show();
            ctx.changed();
          }, { id: "lsm-reset" })))),
      h("p", { class: "result tall", id: "lsm-result" }),
      h("p", { id: "lsm-facts" }),
      h("section", { class: "card" },
        h("h3", { text: t.tableTitle }),
        picker("compare-size", t.size, COMPARE_SIZES.map((v) => [String(v), n(v)]), String(state.size), (v) => {
          state.size = Number(v);
          showTable();
          ctx.changed();
        }),
        h("div", { class: "table-wrap", id: "compare-table", tabIndex: 0, attrs: { role: "region", "aria-label": t.tableTitle } }),
        h("p", { class: "note", text: t.tableNote })),
      h("div", { class: "three" }, ...t.cards.map(([title, text]) => h("section", { class: "card" }, h("h3", { text: title }), h("p", { text })))),
      h("div", { class: "real" }, h("h3", { text: ctx.t.realTitle }), h("ul", {}, ...t.real.map((text) => h("li", { text })))));
  }
  return {
    build,
    show,
    open(next) {
      state = { ...defaultState("compare"), ...next };
      lsm = grow();
      path = null;
      message = null;
    },
    state: () => state,
    stop() {},
    resize() {},
  };
}
