// The crash lab: a transfer on its way from memory to the disk, a plug to pull and a restart.
import { SHIELDS, TROUBLES, outcome } from "./backup.js?v=f84f24b8a6";
import { $, button, h, slider, table, tick } from "./dom.js?v=f84f24b8a6";
import { fill, num } from "./format.js?v=f84f24b8a6";
import { CRASHES } from "./recorded.js?v=f84f24b8a6";
import { defaultState } from "./urlstate.js?v=f84f24b8a6";
import { ACCOUNTS, HOME, START, crash, makeScript, runTo, tryEveryStep } from "./wal.js?v=f84f24b8a6";

const PAGES = Object.freeze(["A", "B", "C"]); // C: the commit log
const SWITCHES = Object.freeze([["fsync", "fsync"], ["wait", "synchronous_commit"], ["images", "full_page_writes"]]);

const late = CRASHES.find((c) => c.happens === "cut" && c.off === "synchronous_commit");

export function crashLab(ctx) {
  let state = defaultState("crash");
  let every = null; // the result of "try every step" for these settings
  let shields = ["mirror", "replica", "nightly"];
  const w = () => ctx.t.crash;
  const n = (value) => num(value, ctx.lang);
  const settings = () => Object.fromEntries(SWITCHES.map(([id]) => [id, !state.off.includes(id)]));
  const script = () => makeScript(settings());

  function open(next) {
    state = { ...state, ...next };
    if (next.off) every = null;
    show();
    ctx.changed();
  }
  function goTo(step) {
    open({ step: Math.min(script().length, Math.max(0, step)), end: "" });
    ctx.say($("crash-result").textContent);
  }
  function end(kind) {
    open({ end: kind });
    const { bank } = runTo(script(), state.step, settings());
    const { bad, worst } = crash(bank, kind);
    ctx.report("crash", { crashed: true, safe: bad === 0, lost: worst.verdict.lost.length, unanswered: worst.verdict.started ? worst.result.done.filter((xid) => !bank.acked.includes(xid)).length : 0 });
    ctx.say(`${$("crash-result").textContent} ${$("crash-verdict").textContent}`);
    $("crash-after").focus({ preventScroll: true });
  }

  // --- Words ------------------------------------------------------------------------------------------------------
  function stepText(step, facts) {
    const t = w().steps;
    if (!step) return w().ready;
    const s = settings();
    switch (step.k) {
      case "change":
        return `${fill(t.change, { xid: step.xid, id: step.id, add: `${step.add > 0 ? "+" : "−"}${Math.abs(step.add)}`, page: HOME[step.id][0] })}${facts.image ? ` ${fill(t.image, { page: HOME[step.id][0] })}` : ""}`;
      case "write":
        return facts.nothing ? t.writeNothing : t.write;
      case "sync":
        return s.fsync ? t.sync : t.syncOff;
      case "ack":
        return fill(s.wait ? t.ack : t.ackEarly, step);
      case "page":
        return facts.nothing ? fill(t.pageNothing, step) : `${fill(t.page, step)}${facts.first ? ` ${t.logFirst}` : ""}`;
      case "sync-pages":
        return s.fsync ? t["sync-pages"] : t.syncOff;
      default:
        return fill(t[step.k], step);
    }
  }
  const recordText = (r) => (r.k === "commit" ? fill(w().records.commit, { xid: r.xid }) : r.k === "checkpoint" ? w().records.checkpoint : `${fill(w().records.change, { xid: r.xid, id: ACCOUNTS.find((id) => HOME[id][0] === r.page && HOME[id][1] === r.half), value: r.value })}${r.image ? ` + ${fill(w().records.image, { page: r.page })}` : ""}`);
  function storyText(e) {
    return fill(e.k === "image" && e.healed ? w().story.healed : w().story[e.k], e);
  }

  // --- The picture --------------------------------------------------------------------------------------------------
  const recordChip = (r) => h("li", { class: `record ${r.k}` }, h("b", { text: String(r.lsn) }), ` ${recordText(r)}`);
  const versions = (rows) => rows.map((row) => row.value).slice(-2).join(" → ");
  /** A page as a card with two lines, one for each half; null: the page is not in this layer. */
  function pageCard(id, halves, dirty = false) {
    const name = id === "C" ? w().commitLog : fill(w().pageName, { id });
    if (!halves) return h("li", { class: "no-page" }, h("b", { text: name }), h("span", { text: "–" }));
    const lines = id === "C" ? [halves[0].filter(Boolean).map((xid) => `T${xid}`).join(" ") || "–"] : ACCOUNTS.filter((a) => HOME[a][0] === id).map((a, i) => `${a}: ${versions(halves[i])}`);
    return h("li", { class: dirty ? "dirty" : "" }, h("b", { text: name }), ...lines.map((text) => h("span", { text })));
  }
  function layer(id, records, pages, note) {
    const t = w().layers[id];
    return h("section", { class: `layer ${id}`, attrs: { "aria-label": t } },
      h("h3", {}, t, " ", h("small", { text: note })),
      h("ul", { class: "log", tabIndex: 0, attrs: { "aria-label": fill(w().logIn, { place: t }) } }, ...(records.length ? records : [h("li", { class: "nothing", text: w().noLog })])),
      h("ul", { class: "pages", attrs: { "aria-label": fill(w().pagesIn, { place: t }) } }, ...pages));
  }
  function showLayers(bank) {
    const t = w();
    const waiting = bank.pending.filter((u) => u.file === "page");
    const halvesOf = (id, units) => (units[`${id}0`] ? (id === "C" ? [units.C0.rows] : [units[`${id}0`].rows, units[`${id}1`].rows]) : null);
    const handed = Object.fromEntries(waiting.map((u) => [u.key, u.value])); // the latest write of each half
    const osLog = bank.pending.filter((u) => u.file === "wal").map((u) => recordChip(u.record));
    if (bank.pending.some((u) => u.file === "control")) osLog.push(h("li", { class: "record checkpoint", text: t.control }));
    $("layers").replaceChildren(
      layer("memory", bank.buffer.map((r) => recordChip(r)), PAGES.map((id) => pageCard(id, bank.pages[id].halves, bank.dirty.includes(id))), t.goneAny),
      layer("os", osLog, PAGES.map((id) => pageCard(id, halvesOf(id, handed))), t.goneCut),
      layer("disk", bank.disk.wal.filter((r) => r.lsn >= bank.disk.control.redo).map((r) => recordChip(r)), PAGES.map((id) => pageCard(id, halvesOf(id, bank.disk.units))), fill(t.stays, { redo: bank.disk.control.redo })));
    for (const list of $("layers").querySelectorAll(".log")) list.scrollLeft = list.scrollWidth;
  }
  function showCrash(bank) {
    const box = $("crash-after");
    box.hidden = !state.end;
    if (!state.end) return;
    const t = w();
    const { ways, bad, worst, all } = crash(bank, state.end);
    const { verdict, result } = worst;
    const lead = state.end === "kill" ? t.killed : bank.pending.length ? fill(all ? t.waysAll : t.waysSome, { n: n(bank.pending.length), ways: n(ways) }) : t.oneWay;
    const faults = [
      !verdict.started ? t.faults.start : null,
      verdict.started && verdict.lost.length ? fill(t.faults.lost, { list: verdict.lost.map((x) => `T${x}`).join(", ") }) : null,
      verdict.partial.length ? fill(t.faults.partial, { list: verdict.partial.map((x) => `T${x}`).join(", ") }) : null,
      verdict.torn.length ? fill(t.faults.torn, { list: verdict.torn.join(", ") }) : null,
      verdict.money ? fill(t.faults.money, { n: `${verdict.money > 0 ? "+" : "−"}${Math.abs(verdict.money)}` }) : null,
    ].filter(Boolean);
    const extra = verdict.started ? result.done.filter((xid) => !bank.acked.includes(xid)) : [];
    $("crash-verdict").className = `result verdict ${bad ? "happened" : "snapshot"}`;
    $("crash-verdict").textContent = [lead, bad ? fill(t.bad, { bad: n(bad), ways: n(ways) }) : ways > 1 ? t.goodAll : t.good, ...faults, extra.length ? fill(t.doubt, { list: extra.map((x) => `T${x}`).join(", ") }) : ""].filter(Boolean).join(" ");
    const told = (id) => bank.acked.flatMap((xid) => (bank.changes[xid] ?? []).filter((c) => c.id === id).map((c) => c.value)).at(-1) ?? START;
    $("crash-table").replaceChildren(table(t.tableCaption, t.tableHeads, ACCOUNTS.map((id) => {
      const now = verdict.started ? result.values[id] : null;
      return [id, n(told(id)), now === null ? "–" : n(now), now === null ? "✗" : now === told(id) ? "✓" : extra.some((xid) => (bank.changes[xid] ?? []).some((c) => c.id === id)) && !bad ? t.newer : "✗"];
    })));
    $("crash-story").replaceChildren(...result.story.map((e) => h("li", { class: e.k, text: storyText(e) })));
  }
  function show() {
    const t = w();
    const list = script();
    state.step = Math.min(state.step, list.length);
    const { bank, facts } = runTo(list, state.step, settings());
    showLayers(bank);
    $("crash-result").textContent = `${state.step ? `${fill(t.stepOf, { n: state.step, of: list.length })} ` : ""}${stepText(list[state.step - 1], facts)}`;
    $("crash-step").max = String(list.length);
    $("crash-step").value = String(state.step);
    $("crash-step").previousElementSibling.textContent = fill(t.stepLabel, { n: state.step, of: list.length });
    $("crash-step").setAttribute("aria-valuetext", fill(t.stepLabel, { n: state.step, of: list.length }));
    $("crash-back").disabled = state.step === 0;
    $("crash-next").disabled = state.step >= list.length;
    $("client").textContent = bank.acked.length ? fill(t.client, { list: bank.acked.map((xid) => `T${xid}`).join(", ") }) : t.clientNothing;
    for (const [id] of SWITCHES) $(`set-${id}`).checked = !state.off.includes(id);
    showCrash(bank);
    showEvery();
  }
  function showEvery() {
    const t = w();
    $("every-result").hidden = !every;
    if (!every) return;
    const bad = every.filter((x) => x.cut.bad || x.kill.bad).length;
    const ways = every.reduce((sum, x) => sum + x.cut.ways + x.kill.ways, 0);
    $("every-text").textContent = fill(bad ? t.everyBad : t.everyGood, { steps: every.length, bad, ways: n(ways) });
    const list = script();
    $("every-table").replaceChildren(table(t.everyCaption, t.everyHeads, every.map((x) => [x.step, x.step ? stepName(list[x.step - 1]) : "–", mark(x.kill), mark(x.cut)])));
  }
  const mark = ({ bad, ways }) => h("span", { class: `cell ${bad ? "can" : "cannot"}`, text: bad ? fill(w().badOf, { bad: n(bad), ways: n(ways) }) : `✓ ${n(ways)}` });
  const stepName = (step) => fill(w().short[step.k], step);
  function showShields() {
    const t = w();
    for (const id of SHIELDS) $(`shield-${id}`).checked = shields.includes(id);
    $("shield-table").replaceChildren(table(null, t.shieldHeads, TROUBLES.map((trouble) => {
      const { by, lost } = outcome(trouble, shields);
      const good = by !== null && lost !== "unknown";
      return [t.troubles[trouble], by ? t.shields[by] : "–", h("span", { class: `cell ${good ? "cannot" : "can"}`, text: t.lost[lost] })];
    })));
  }

  function build() {
    const t = w();
    return h("div", {},
      h("div", { class: "lab-core" },
        h("div", { class: "stage" }, h("div", { class: "view layers", id: "layers" })),
        h("div", { class: "controls" },
          h("p", { class: "client", id: "client" }),
          h("div", { class: "row" }, button("‹", () => goTo(state.step - 1), { id: "crash-back", class: "btn square", ariaLabel: t.back }), button(t.next, () => goTo(state.step + 1), { id: "crash-next", class: "btn primary" }), button(t.cut, () => end("cut"), { id: "crash-cut", class: "btn danger" }), button(t.kill, () => end("kill"), { id: "crash-kill" })),
          slider("crash-step", (v) => fill(t.stepLabel, { n: v, of: script().length }), { min: 0, max: script().length, value: state.step }, (v) => open({ step: v, end: "" })),
          h("div", { class: "row settings" }, ...SWITCHES.map(([id, name]) => tick(`set-${id}`, name, !state.off.includes(id), (on) => open({ off: SWITCHES.map(([x]) => x).filter((x) => (x === id ? !on : state.off.includes(x))), end: "" })))))),
      h("p", { class: "result tall", id: "crash-result" }),
      h("section", { class: "card", id: "crash-after", hidden: true, tabIndex: -1, attrs: { "aria-labelledby": "crash-after-title" } },
        h("h3", { id: "crash-after-title", text: t.afterTitle }),
        h("p", { class: "result verdict", id: "crash-verdict" }),
        h("div", { class: "two" },
          h("div", { class: "table-wrap", id: "crash-table", tabIndex: 0, attrs: { role: "region", "aria-label": t.tableCaption } }),
          h("div", {}, h("p", { class: "note", text: t.storyIntro }), h("ol", { class: "steps", id: "crash-story", tabIndex: 0, attrs: { "aria-label": t.storyTitle } })))),
      h("ul", { class: "about" }, ...SWITCHES.map(([id, name]) => h("li", {}, h("code", { text: name }), `: ${t.about[id]}`))),
      h("section", { class: "card" },
        h("h3", { text: t.everyTitle }),
        h("p", { text: t.everyIntro }),
        button(t.every, () => {
          every = tryEveryStep(script(), settings());
          showEvery();
          ctx.say($("every-text").textContent);
        }, { id: "every" }),
        h("div", { id: "every-result", hidden: true },
          h("p", { class: "result", id: "every-text" }),
          h("details", {}, h("summary", { text: ctx.t.asTable }), h("div", { class: "table-wrap", id: "every-table", tabIndex: 0, attrs: { role: "region", "aria-label": t.everyTitle } })))),
      h("section", { class: "card" },
        h("h3", { text: t.realTitle }),
        h("p", { text: t.realIntro }),
        h("div", { class: "table-wrap", id: "crash-real", tabIndex: 0, attrs: { role: "region", "aria-label": t.realTitle } },
          table(null, t.realHeads, CRASHES.map((c) => [`${t.happens[c.happens]}, ${c.off ? fill(t.isOff, { name: c.off }) : t.allOn}${c.checksums ? "" : `, ${t.noSums}`}`, `${c.perfect}/${c.trials}`, `${c.lost}/${c.trials}`, `${c.wrong}/${c.trials}`, `${c.broken}/${c.trials}`]))),
        h("p", { class: "note", text: fill(t.realNote, { payments: n(late.payments), confirmed: n(late.confirmed) }) })),
      h("section", { class: "part", id: "backup" },
        h("h3", { text: t.backupTitle }),
        h("p", { text: t.backupIntro }),
        h("div", { class: "row" }, ...SHIELDS.map((id) => tick(`shield-${id}`, t.shields[id], shields.includes(id), (on) => {
          shields = SHIELDS.filter((x) => (x === id ? on : shields.includes(x)));
          showShields();
        }))),
        h("div", { class: "table-wrap", id: "shield-table", tabIndex: 0, attrs: { role: "region", "aria-label": t.backupTitle } }),
        h("p", { text: t.backupWhy }),
        h("h4", { text: t.drillTitle }),
        h("p", { text: t.drillIntro }),
        h("pre", { class: "sql", tabIndex: 0, attrs: { role: "region", "aria-label": t.drillTitle }, text: t.drill }),
        h("p", { class: "note", text: t.drillNote })),
      h("p", { class: "notice plain", text: t.model }),
      h("div", { class: "real" }, h("h3", { text: ctx.t.realTitle }), h("ul", {}, ...t.real.map((text) => h("li", { text })))));
  }

  return {
    build,
    show() {
      show();
      showShields();
    },
    open(next) {
      state = { ...defaultState("crash"), ...next };
      every = null;
    },
    state: () => state,
    stop() {},
    resize() {},
  };
}
