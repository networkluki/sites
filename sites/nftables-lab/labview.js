// Draws what belongs to the text and the packet: the state line, the problems, the verdict and the trace.
import { $, h } from "./dom.js?v=7b76a23bcf";
import { errorText, reasonText } from "./explain.js?v=7b76a23bcf";
import { duration, fill, visible } from "./format.js?v=7b76a23bcf";
import { chainLabel, traceGroups, verdictText } from "./trace.js?v=7b76a23bcf";

const MAX_LIST = 60;
/** A button that goes to a line of the text; app.js listens for data-line. */
export const lineButton = (line, col, end, t) =>
  h("button", { type: "button", class: "btn small go-line", text: fill(col ? t.lineCol : t.line, { line, col }), attrs: { "data-line": String(line), ...(col ? { "data-col": String(col) } : {}), ...(end ? { "data-end": String(end) } : {}) } });

export function showState(model, t) {
  const errors = model.errors.length;
  const notes = model.notes.filter((n) => n.kind !== "version").length;
  const status = model.status === "ok" && model.empty ? "empty" : model.status;
  const n = status === "error" ? errors : notes;
  const chains = model.chains.length;
  $("state").dataset.status = status;
  $("state-text").textContent = fill(n === 1 && t.state[`${status}1`] ? t.state[`${status}1`] : t.state[status], { n, rules: model.rules.length, chains });
  $("state-link").hidden = status !== "error" && status !== "partial";
}

export function showProblems(model, lang, t) {
  const box = $("problem-list");
  const notes = model.notes.filter((n) => n.kind !== "version");
  const list = (items, text) => h("ul", { class: "problems" }, ...items.slice(0, MAX_LIST).map((e) => h("li", {}, lineButton(e.line, e.col, e.end, t), " ", h("span", { text: text(e) }))), items.length > MAX_LIST ? h("li", { text: fill(t.moreItems, { n: items.length - MAX_LIST }) }) : null);
  const parts = [];
  if (model.errors.length) parts.push(h("h3", { class: "bad", text: t.errorsTitle }), list(model.errors, (e) => errorText(e, lang, t)));
  if (notes.length) parts.push(h("h3", { class: "doubt", text: t.notesTitle }), list(notes, (n) => reasonText(n, lang)));
  box.replaceChildren(...(parts.length ? parts : [h("p", { text: t.problemsNone })]));
}

export function showVerdict(result, lang, t, packetProblem = null) {
  const verdict = packetProblem ? "error" : result.verdict;
  $("verdict").dataset.verdict = verdict;
  $("verdict-word").textContent = packetProblem ? t.packetWrong : t.verdict[verdict];
  $("verdict-why").textContent = packetProblem ?? verdictText(result, lang, t);
}

/** One line for each chain the packet passes, for wide screens. */
export function showHops(result, t) {
  const skipped = (result?.events ?? []).filter((e) => e.t === "skip").map((e) => ({ hook: e.hook, chain: e.chain, text: t.hop.skipped, kind: "skip" }));
  const passed = (result?.chains ?? []).map((c) => {
    const by = c.decided;
    const verdict = by ? t.verdictWord[by.v] : "";
    const line = by && !by.policy ? by.rule.line : null;
    return { hook: c.hook, chain: c.chain, kind: by?.v ?? "maybe", text: !by ? t.hop.several : line ? fill(t.hop.decided, { line, verdict }) : fill(t.hop.policy, { verdict }) };
  });
  const all = [...passed, ...skipped].sort((a, b) => order(result, a.chain) - order(result, b.chain)).slice(0, 8);
  $("hop-list").replaceChildren(...all.map((x) => h("li", { attrs: { "data-kind": x.kind } }, h("span", { text: `${x.hook}: ${visible(`${x.chain.table.name} ${x.chain.name}`, 40)}` }), h("strong", { text: x.text }))));
  $("hops").hidden = all.length === 0;
}
const order = (result, chain) => result.events.findIndex((e) => (e.t === "base" || e.t === "skip") && e.chain === chain);

function groupNode(group, n, t) {
  const { chain } = group;
  const policy = chain.policy ? (chain.policy.value ?? "?") : "accept";
  const title = h("h4", {}, h("span", { text: `${n}. ${visible(chainLabel(chain))}` }));
  const sub = h("p", { class: "note", text: fill(t.priorityPolicy, { hook: group.hook, priority: chain.base.priority, policy }) });
  if (group.skipped) return h("section", { class: "trace-group" }, title, sub, h("p", { text: group.skipped }));
  const rows = group.rows.map((r) => {
    const row = h("li", { class: `step ${r.kind}`, attrs: { "data-r": r.r ?? r.kind, "data-mark": r.mark, "data-depth": String(Math.min(r.depth, 5)) } }, h("span", { class: "mk", text: r.mark, attrs: { "aria-hidden": "true" } }));
    const body = h("div", { class: "step-body" });
    if (r.line) body.append(lineButton(r.line, null, null, t), " ");
    if (r.text) body.append(h("code", { text: visible(r.text, 300) }));
    body.append(h("span", { class: "outcome", text: r.note }));
    row.append(body);
    return row;
  });
  return h("section", { class: "trace-group" }, title, sub, h("ol", { class: "trace-steps" }, ...rows));
}

export function showTrace(result, model, lang, t) {
  const body = $("trace-body");
  if (!result || result.verdict === "error") {
    body.replaceChildren(h("p", { text: t.traceEmpty }));
    return;
  }
  const { groups, cut } = traceGroups(result, lang, t);
  const parts = [h("p", {}, h("strong", { text: t.verdict[result.verdict] }), ` — ${verdictText(result, lang, t)}`)];
  if (result.unsure.length) parts.push(h("h4", { text: t.whyTitle }), h("ul", {}, ...result.unsure.map((u) => h("li", { text: reasonText(u, lang) }))));
  if (result.assume.length) parts.push(h("h4", { text: t.assumeTitle }), h("ul", {}, ...result.assume.map((a) => h("li", { text: a.kind === "limit" ? t.assume[a.limits] : fill(t.assume[a.kind], { name: visible(a.name), after: a.first ? duration(a.first) : "" }) }))));
  parts.push(...groups.map((g, i) => groupNode(g, i + 1, t)));
  if (cut) parts.push(h("p", { text: t.traceCut }));
  parts.push(h("p", { class: "note", text: t.onlyFile }));
  body.replaceChildren(...parts);
}
