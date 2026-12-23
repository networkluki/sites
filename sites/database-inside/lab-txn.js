// The transaction lab: two or three sessions stepped by hand, with every version of every row.
import { happened, matrix, suggested, verdictOf } from "./anomalies.js?v=f84f24b8a6";
import { $, button, h, picker, table } from "./dom.js?v=f84f24b8a6";
import { fill } from "./format.js?v=f84f24b8a6";
import { SCENARIO_IDS, allows, setupOf, sqlOf } from "./scenarios.js?v=f84f24b8a6";
import { ENGINES, FIRST_XID, LEVELS, LEVEL_SQL, available, createWorld, fate, horizon, locksOf, sees, step } from "./txn.js?v=f84f24b8a6";
import { defaultState } from "./urlstate.js?v=f84f24b8a6";

export function txnLab(ctx) {
  let state = defaultState("txn");
  let world = replay();
  const w = () => ctx.t.txn;

  function replay() {
    const fresh = createWorld(setupOf(state.scenario, state.engine, state.level));
    for (const name of state.order) step(fresh, name);
    return fresh;
  }
  function open(next) {
    state = { ...state, ...next };
    if (!allows(state.scenario, state.engine)) state.engine = "pg";
    world = replay();
    show();
    ctx.changed();
  }
  function go(name) {
    if (!available(world).includes(name)) return;
    const entries = step(world, name);
    state.order += name;
    show();
    ctx.changed();
    ctx.report("txn", { scenario: state.scenario, level: state.level, verdict: verdictOf(state.scenario, world), deadlock: happened("deadlock", world) });
    ctx.say(`${entries.map((e) => `${e.session}: ${resultText(e)}`).join(" ")} ${verdictText()}`);
    // The button may be disabled now; the focus stays where the reader can go on.
    if ($(`next-${name}`).disabled) (available(world).map((x) => $(`next-${x}`))[0] ?? $("txn-back")).focus();
  }
  /** Plays the suggested order to the end; what is left over then runs in turn. */
  function playAll() {
    state.order = "";
    world = replay();
    let rest = suggested(state.scenario);
    for (let guard = 0; guard < 40; guard += 1) {
      const free = available(world);
      if (!free.length) break;
      const at = [...rest].findIndex((name) => free.includes(name));
      const name = at < 0 ? free[0] : rest[at];
      if (at >= 0) rest = rest.slice(at + 1);
      state.order += name;
      step(world, name);
    }
    show();
    ctx.changed();
    ctx.report("txn", { scenario: state.scenario, level: state.level, verdict: verdictOf(state.scenario, world), deadlock: happened("deadlock", world) });
    ctx.say(verdictText());
  }

  // --- Words ---------------------------------------------------------------------------------------------------
  function resultText({ result }) {
    const r = w().results;
    switch (result.kind) {
      case "rows":
        return fill(r.rows, { rows: result.rows.length ? result.rows.map((row) => row.join(", ")).join(" · ") : r.nothing });
      case "count":
        return fill(r.count, { n: result.n });
      case "wait":
        return fill(r.wait, { who: result.for.join(", ") });
      case "error":
        return fill(r.errors[result.code], { code: result.code });
      case "vacuum":
        return fill(r.vacuum, result);
      default:
        return r[result.kind];
    }
  }
  function verdictText() {
    const v = verdictOf(state.scenario, world);
    const t = w().verdict;
    if (v === "running") return state.order ? t.running : t.start;
    if (v === "happened") return `${t.yes} ${t.happened[state.scenario]}`;
    return `${t.no} ${t[v]}`;
  }

  // --- The picture -----------------------------------------------------------------------------------------------
  function sessionCard(s) {
    const t = w();
    const results = new Map();
    for (const e of world.log) if (e.session === s.name) results.set(e.step, e); // the answer replaces "waits"
    const can = s.state === "ready";
    const status = s.state === "waiting" ? fill(t.states.waiting, { who: s.waitingFor.join(", ") }) : t.states[s.state];
    const next = button(fill(t.next, { name: s.name }), () => go(s.name), { id: `next-${s.name}`, class: "btn primary", disabled: !can });
    return h("section", { class: `session ${s.state}`, attrs: { "aria-labelledby": `session-${s.name}` } },
      h("div", { class: "session-head" }, h("h3", { id: `session-${s.name}`, text: fill(t.session, { name: s.name }) }), h("span", { class: `state ${s.state}`, text: status })),
      next,
      h("ol", { class: "script" }, ...s.script.map((one, i) => {
        const e = results.get(i);
        const now = i === s.pc && s.state !== "failed" && s.state !== "done";
        const kind = e?.result.kind ?? "";
        return h("li", { class: `${now ? "now" : e ? "past" : s.state === "failed" ? "never" : "later"}`, attrs: now ? { "aria-current": "step" } : {} },
          h("code", { text: sqlOf(one, world, i <= s.pc ? s.vars : null) }),
          e ? h("span", { class: `answer ${kind}`, text: resultText(e) }) : null);
      })));
  }
  function show() {
    const t = w();
    $("sessions").replaceChildren(...Object.values(world.sessions).map(sessionCard));
    $("txn-about").textContent = t.about[state.scenario];
    $("txn-verdict").textContent = verdictText();
    $("txn-verdict").className = `result verdict ${verdictOf(state.scenario, world)}`;
    $("txn-back").disabled = !state.order;
    $("txn-restart").disabled = !state.order;
    $("txn-level-note").textContent = t.levelNotes[state.engine][state.level];
    $("txn-engine").value = state.engine;
    $("txn-engine").querySelector('option[value="my"]').disabled = !allows(state.scenario, "my");
    $("txn-level").value = state.level;
    showVersions();
    showLocks();
    showMatrix();
  }
  function showVersions() {
    const t = w();
    const names = Object.keys(world.sessions).filter((name) => state.scenario !== "bloat" || name !== "C");
    const seen = Object.fromEntries(names.map((name) => [name, new Set(sees(world, name))]));
    const columns = Object.keys(world.versions[0]?.row ?? { id: 0 });
    const limit = horizon(world);
    const pg = state.engine === "pg";
    const xidText = (xid) => (xid === null ? "–" : xid === FIRST_XID ? `${xid}` : `${xid} (${world.xacts.get(xid).session}${world.xacts.get(xid).state === "active" ? `, ${t.open}` : world.xacts.get(xid).state === "aborted" ? `, ${t.undone}` : ""})`);
    const rows = [...world.versions].sort((a, b) => a.row.id - b.row.id || a.n - b.n).map((v) => [
      ...columns.map((col) => v.row[col]), xidText(v.xmin), xidText(v.xmax), t.fates[pg ? fate(world, v, limit) : v.xmax === null ? "live" : "undo"], ...names.map((name) => (seen[name].has(v.n) ? `✓ ${name}` : "")),
    ]);
    $("versions").replaceChildren(table(null, [...columns, ...(pg ? ["xmin", "xmax"] : [t.madeBy, t.replacedBy]), t.stateHead, ...names.map((name) => fill(t.seenBy, { name }))], rows));
    $("versions-note").textContent = pg ? t.versionsPg : t.versionsMy;
  }
  function showLocks() {
    const t = w();
    const list = locksOf(world);
    $("locks").replaceChildren(...(list.length ? list.map((l) => h("li", { class: l.waiting ? "waiting" : "", text: fill(l.waiting ? t.lockWait : t.lockHold, { who: l.session, what: fill(t.locks[l.kind], { key: l.key === null ? t.afterLast : `id ${l.key}` }), mode: l.mode === "S" ? t.shared : t.exclusive }) })) : [h("li", { text: t.noLocks })]));
  }
  let rowsOfMatrix = null;
  function showMatrix() {
    const t = w();
    rowsOfMatrix ??= matrix();
    const word = (value) => (value === null ? "–" : value ? t.can : t.cannot);
    const heads = [t.anomaly, ...LEVELS.map((level) => LEVEL_SQL[level])];
    const part = (caption, get) => table(caption, heads, rowsOfMatrix.map((row) => [t.names[row.scenario], ...LEVELS.map((level) => h("span", { class: `cell ${get(row) === null ? "" : get(row)[level] ? "can" : "cannot"}${row.scenario === state.scenario ? " here" : ""}`, text: word(get(row) === null ? null : get(row)[level]) }))]));
    $("matrix").replaceChildren(part(t.standard, (row) => row.standard), part("PostgreSQL 16", (row) => row.pg), part("MySQL 8.0 (InnoDB)", (row) => row.my));
  }

  function build() {
    const t = w();
    return h("div", {},
      h("div", { class: "row picks-row" },
        picker("txn-scenario", t.scenario, SCENARIO_IDS.map((id) => [id, t.names[id]]), state.scenario, (id) => open({ scenario: id, order: "" })),
        picker("txn-engine", t.engine, ENGINES.map((id) => [id, t.engines[id]]), state.engine, (id) => open({ engine: id, order: "" })),
        picker("txn-level", t.level, LEVELS.map((id) => [id, LEVEL_SQL[id]]), state.level, (id) => open({ level: id, order: "" }))),
      h("p", { id: "txn-about" }),
      h("div", { class: "row" },
        button(t.back, () => {
          open({ order: state.order.slice(0, -1) });
          if ($("txn-back").disabled) $("next-A").focus();
        }, { id: "txn-back" }),
        button(t.restart, () => {
          open({ order: "" });
          $("next-A").focus();
        }, { id: "txn-restart" }),
        button(t.playAll, playAll, { id: "txn-play" })),
      h("div", { class: "sessions", id: "sessions" }),
      h("p", { class: "result verdict", id: "txn-verdict" }),
      h("p", { class: "note", id: "txn-level-note" }),
      h("div", { class: "two wide-first" },
        h("section", { class: "card" }, h("h3", { text: t.versionsTitle }), h("div", { class: "table-wrap", id: "versions", tabIndex: 0, attrs: { role: "region", "aria-label": t.versionsTitle } }), h("p", { class: "note", id: "versions-note" })),
        h("section", { class: "card" }, h("h3", { text: t.locksTitle }), h("ul", { class: "locks", id: "locks" }), h("p", { class: "note", text: t.locksNote }))),
      h("section", { class: "part" },
        h("h3", { text: t.matrixTitle }),
        h("p", { text: t.matrixIntro }),
        h("div", { class: "table-wrap matrix", id: "matrix", tabIndex: 0, attrs: { role: "region", "aria-label": t.matrixTitle } }),
        h("p", { class: "note", text: t.matrixNote })),
      h("p", { class: "notice plain", text: t.model }),
      h("div", { class: "real" }, h("h3", { text: ctx.t.realTitle }), h("ul", {}, ...t.real.map((text) => h("li", { text })))));
  }

  return {
    build,
    show,
    open(next) {
      state = { ...defaultState("txn"), ...next };
      world = replay();
    },
    state: () => state,
    stop() {},
    resize() {},
  };
}
