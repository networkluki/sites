// The index lab: choose indexes for a table and see which plan a planner takes, and why.
import { $, button, h, picker, table } from "./dom.js?v=f84f24b8a6";
import { bytes, fill, num, percent } from "./format.js?v=f84f24b8a6";
import { INDEXES, INDEX_IDS, QUERIES, ROWS, holds, indexSql, querySql } from "./orders.js?v=f84f24b8a6";
import { COST, facts, maskOf, pagesWritten, plan, queryById, share } from "./planner.js?v=f84f24b8a6";
import { REAL, realPlan } from "./plans-real.js?v=f84f24b8a6";
import { PG_WRITES } from "./recorded.js?v=f84f24b8a6";
import { defaultState } from "./urlstate.js?v=f84f24b8a6";

const SHOWN = 8; // plans in the list

export function indexLab(ctx) {
  let state = defaultState("index");
  const w = () => ctx.t.index;
  const n = (value, decimals = 0) => num(value, ctx.lang, decimals);
  const query = () => queryById(state.query);

  function changed() {
    show();
    ctx.changed();
    const { plans } = plan(query(), state.indexes);
    const best = plans[0];
    ctx.report("index", { kind: best.kind, leading: leadingIndex() !== null });
    ctx.say(verdict(best));
  }
  /** An index that is there and begins with a column of the query's conditions. */
  function leadingIndex() {
    const cols = query().where.map((c) => c.col);
    return INDEXES.find((x) => state.indexes.includes(x.id) && !x.where && cols.includes(x.columns[0])) ?? null;
  }
  const names = (p) => p.indexes.join(" + ");
  const planName = (p) => fill(w().kinds[p.kind], { index: names(p), a: p.indexes[0], b: p.indexes[1] });
  function verdict(best) {
    return `${fill(w().chosen, { plan: planName(best) })} ${why(best)}`;
  }
  /** Why this plan won, in one or two sentences. */
  function why(best) {
    const f = facts();
    const texts = w().why;
    const hits = n(best.rows);
    if (best.kind === "seq" || best.kind === "sort") {
      const { plans, refused } = plan(query(), state.indexes);
      const other = plans.find((p) => p.kind !== "seq" && p.kind !== "sort");
      if (other) {
        const part = query().where.reduce((p, c) => p * share(c, f), 1);
        return fill(other.how.search.length ? texts.many : texts.scattered, { index: names(other), part: percent(part, ctx.lang), cost: n(other.cost), seq: n(best.cost) });
      }
      if (refused.length) return refused.map((r) => fill(w().reasons[r.reason], { index: r.index })).join(" ");
      return query().order ? texts.nothingSort : texts.nothing;
    }
    if (query().order) return fill(texts.sorted, { index: names(best), n: query().limit });
    if (best.kind === "only") return fill(texts.only, { index: names(best) });
    if (best.kind === "and") return fill(texts.and, { a: best.indexes[0], b: best.indexes[1], rows: hits });
    if (best.indexes[0] === "orders_pkey") return texts.key;
    if (best.kind === "bitmap") return fill(texts.bitmap, { index: names(best), rows: hits, pages: n(best.pages) });
    return fill(best.how.search.length || best.indexes[0] === "i_open" ? texts.index : texts.wholeIndex, { index: names(best), rows: hits, pages: n(best.pages) });
  }

  function show() {
    const q = query();
    const { plans, refused } = plan(q, state.indexes);
    const best = plans[0];
    const mask = maskOf(state.indexes);
    const real = facts().rows.filter((row) => q.where.every((c) => holds(row, c))).length;
    $("index-sql").textContent = querySql(q);
    $("index-verdict").replaceChildren(h("strong", { text: fill(w().chosen, { plan: planName(best) }) }), ` ${why(best)}`);
    const most = plans.slice(0, SHOWN).at(-1).cost;
    $("index-plans").replaceChildren(...plans.slice(0, SHOWN).map((p, i) => {
      const bar = h("span", { class: "bar" });
      bar.style.setProperty("--part", String(Math.max(0.004, p.cost / most)));
      return h("li", { class: i === 0 ? "best" : "", attrs: { "data-plan": p.kind } },
        h("span", { class: "plan-name" }, i === 0 ? "✓ " : "", planName(p)),
        h("span", { class: "plan-cost", text: fill(w().cost, { cost: n(p.cost, p.cost < 100 ? 1 : 0) }) }),
        bar,
        h("span", { class: "plan-work", text: fill(w().work, { pages: n(p.pages), index: n(p.indexPages ?? 0), rows: n(p.looked) }) }));
    }));
    $("index-more").textContent = plans.length > SHOWN ? fill(w().morePlans, { n: plans.length - SHOWN }) : "";
    $("index-out").replaceChildren(...refused.map((r) => h("li", { text: fill(w().reasons[r.reason], { index: r.index }) })));
    $("index-out").hidden = !refused.length;
    $("index-rows").textContent = fill(w().estimate, { rows: n(best.rows), real: n(q.limit ?? real), all: n(ROWS) });
    $("index-real").replaceChildren(table(w().realCaption, w().realHeads, Object.entries(REAL).map(([db, { name }]) => {
      const text = realPlan(db, q.id, mask);
      return [name, text === null ? w().noPartial : h("code", { text })];
    })));
    for (const id of INDEX_IDS) $(`has-${id}`).checked = state.indexes.includes(id);
    const count = state.indexes.length;
    const wal = PG_WRITES[count];
    $("index-writes").textContent = fill(w().writes, { n: count, pages: pagesWritten(state.indexes), wal: bytes(wal, ctx.lang), times: n(wal / PG_WRITES[0], 1), base: bytes(PG_WRITES[0], ctx.lang) });
    const size = state.indexes.reduce((sum, id) => sum + facts().indexes[id].pages, 0);
    $("index-size").textContent = fill(w().size, { table: n(facts().pages), index: n(size) });
    $("index-create").textContent = state.indexes.length ? state.indexes.map((id) => indexSql(INDEXES.find((x) => x.id === id))).join("\n") : w().noIndexes;
  }
  function toggle(id, on) {
    state.indexes = INDEX_IDS.filter((x) => (x === id ? on : state.indexes.includes(x)));
    changed();
  }

  function build() {
    const t = w();
    return h("div", {},
      h("div", { class: "lab-core index-core" },
        h("div", { class: "stage" },
          picker("index-query", t.query, QUERIES.map((q) => [q.id, t.queries[q.id]]), state.query, (id) => {
            state.query = id;
            changed();
          }),
          h("pre", { class: "sql wrap", id: "index-sql", tabIndex: 0, attrs: { role: "region", "aria-label": t.sqlLabel } })),
        h("fieldset", { class: "controls picks" },
          h("legend", { text: t.indexes }),
          ...INDEXES.map((x) => {
            const input = h("input", { type: "checkbox", id: `has-${x.id}` });
            input.addEventListener("change", () => toggle(x.id, input.checked));
            return h("label", { class: "check pick" }, input, h("span", {}, h("code", { text: `(${x.columns.join(", ")})${x.where ? ` WHERE ${x.where.col} = '${x.where.value}'` : ""}` }), h("small", { text: t.about[x.id] })));
          }),
          h("div", { class: "row" },
            button(t.none, () => {
              state.indexes = [];
              changed();
            }, { id: "index-none" }))),
        h("div", { class: "outcome" },
          h("p", { class: "result tall", id: "index-verdict" }),
          h("ol", { class: "plans", id: "index-plans", attrs: { "aria-label": t.plansTitle } }),
          h("p", { class: "note", id: "index-more" }))),
      h("ul", { class: "reasons", id: "index-out" }),
      h("p", { id: "index-rows" }),
      h("section", { class: "card" },
        h("h3", { text: t.realTitle }),
        h("p", { text: t.realIntro }),
        h("div", { class: "table-wrap", id: "index-real", tabIndex: 0, attrs: { role: "region", "aria-label": t.realTitle } }),
        h("p", { class: "note", text: t.realNote })),
      h("div", { class: "two" },
        h("section", { class: "card" }, h("h3", { text: t.writesTitle }), h("p", { id: "index-writes" }), h("p", { id: "index-size" }), h("p", { class: "note", text: t.writesNote })),
        h("section", { class: "card" }, h("h3", { text: t.createTitle }), h("pre", { class: "sql", id: "index-create", tabIndex: 0, attrs: { role: "region", "aria-label": t.createTitle } }), h("p", { class: "note", text: t.createNote }))),
      h("p", { class: "notice plain", text: fill(t.model, { seq: COST.seqPage, random: COST.randomPage }) }),
      h("div", { class: "real" }, h("h3", { text: ctx.t.realTitle }), h("ul", {}, ...t.real.map((text) => h("li", { text })))));
  }

  return {
    build,
    show,
    open(next) {
      state = { ...defaultState("index"), ...next };
    },
    state: () => state,
    stop() {},
    resize() {},
  };
}
