// The latest packet in words: what it was, which rule decided in every chain and why, what was
// written to the log and what fail2ban made of it.
import { h } from "./dom.js?v=37851ccf2d";
import { formatTime, setName } from "./fail2ban.js?v=37851ccf2d";
import { clock, fill, percent } from "./format.js?v=37851ccf2d";
import { EARLY, LATER, ruleText } from "./rules.js?v=37851ccf2d";
import { marksOf } from "./pipeline.js?v=37851ccf2d";
import { isDone, shares } from "./sim.js?v=37851ccf2d";

export function whatText({ event: e }, t) {
  const w = t.whats;
  if (e.kind === "req") return fill(e.client ? w.reqVia : w.req, e);
  if (e.kind === "nd") return w[e.icmp];
  if (e.kind === "probe") return fill(e.flags === "F" ? w.probeF : w.probeS, e);
  return fill(w[e.kind], e);
}
export const headText = (record, t) => `${fill(t.traceHead, { n: record.n, time: clock(record.t), who: t.roles[record.event.role], src: record.event.src })} ${whatText(record, t)}.`;
export function scoreText(sim, lang, t) {
  const { legit, hostile } = shares(sim);
  return fill(t.summaryScore, { a: percent(legit, lang), b: percent(hostile, lang) });
}
/** One or two sentences for screen readers and for the live region. */
export function summaryText(sim, lang, t) {
  const last = sim.records.at(-1);
  const text = fill(t.summary, { sent: sim.sent, score: scoreText(sim, lang, t), last: last ? `${headText(last, t)} ${t.ends[last.end]}` : t.traceEmpty });
  return isDone(sim) ? `${fill(t.finished, { score: "" }).trim()} ${text}` : text;
}

const line = (text, code = null) => {
  const li = h("li", {}, text);
  if (code !== null) li.append(h("code", { text: code }));
  return li;
};
/** A sentence that ends with a rule or a log line, which is shown as code. */
const withCode = (template, values, code) => line(fill(template, { ...values, text: "" }), code);

function chainLines(result, state, rules, t) {
  const w = t.trace;
  if (result.chain === "f2b") return [line(result.by === "policy" ? w.f2bMiss : fill(w.f2bHit, { set: result.by }))];
  const out = [];
  const misses = [];
  for (const { rule, why } of result.rules) {
    if (why !== null) misses.push(h("li", {}, fill(w.noMatch, { n: rule + 1, why: fill(w.why[why], { state }) }), " ", h("code", { text: ruleText(rules[rule], rule) })));
    else out.push(withCode(result.by === rule ? w.match : w.matchPass, { n: rule + 1 }, ruleText(rules[rule], rule)));
  }
  if (result.by === "policy") out.push(line(result.chain === "input" ? fill(w.policy, { policy: result.verdict }) : w.policyNone));
  out.push(line(w.verdict[result.verdict]));
  if (misses.length) out.push(h("li", { class: "misses" }, h("details", {}, h("summary", { text: w.allRules }), h("ul", {}, ...misses))));
  return out;
}

function jailLines(record, sim, t) {
  if (!record.failures.length) return record.logs.length ? [line(t.jailNone)] : [];
  return record.failures.map((f) => {
    const values = { jail: f.jail, ip: f.ip, n: f.count, max: sim.f2b.maxretry, time: f.ban ? formatTime(f.ban.length) : "" };
    if (f.ignored) return line(fill(t.jailIgnored, values));
    if (f.ban) return line(`${fill(t.jailBan, values)} ${setName(f.jail, f.ip)}`);
    return line(fill(f.count >= sim.f2b.maxretry ? t.jailBusy : t.jailLine, values));
  });
}

/** The trace as nodes. `config` is the rule set the packet met. */
export function traceNodes(record, sim, config, lang, t) {
  const nodes = [];
  if (isDone(sim)) nodes.push(h("p", { class: "end", id: "finished", text: `${fill(t.finished, { score: scoreText(sim, lang, t) })} ${t.finishedHint}` }));
  if (!record) return [...nodes, h("p", { class: "note", text: t.traceEmpty })];
  nodes.push(h("p", { text: headText(record, t) }), h("p", { class: "end", id: "trace-end", text: t.ends[record.end] }));
  const marks = new Map(marksOf(record));
  const steps = h("ol", { class: "trace-steps" });
  const step = (stage, items, mark = marks.get(stage)) => {
    if (items.length) steps.append(h("li", { attrs: { "data-stage": stage, ...(mark ? { "data-mark": mark } : {}) } }, h("strong", { text: t.stageNames[stage] }), h("ul", {}, ...items)));
  };
  step("set", record.lifted.map((x) => line(fill(t.trace.lifted, x))), "pass");
  const { result } = record;
  if (!result) step("nic", [line(fill(t.trace[record.end], { client: record.event.client ?? "" }))]);
  else {
    const early = result.chains.find((c) => c.chain === "prerouting");
    const state = result.state;
    const dropped = early && early.verdict !== "accept";
    step("prerouting", [...(early ? chainLines(early, state, EARLY.rules, t) : []), line(dropped ? t.trace.noState : fill(t.trace.state, { state }))]);
    for (const chain of result.chains) if (chain !== early) step(chain.chain, chainLines(chain, state, chain.chain === "later" ? LATER.rules : config.rules, t));
    if (record.path.includes("socket")) step(record.path.includes("app") ? "app" : "socket", [line(t.ends[record.end])]);
    step("log", record.logs.map((l) => line(`${l.file}: `, l.text)));
    step(record.failures.some((f) => f.ban) ? "set" : record.failures.length ? "jail" : "filter", jailLines(record, sim, t), record.failures.length ? "pass" : "idle");
  }
  nodes.push(steps);
  return nodes;
}
/** The lines of the rule set that the packet matched: "input:3", "input:policy", … */
export const hitLines = (record) => new Set(record?.result ? record.result.chains.filter((c) => c.chain !== "f2b").flatMap((c) => [...c.rules.filter((r) => r.why === null).map((r) => `${c.chain}:${r.rule}`), ...(c.by === "policy" ? [`${c.chain}:policy`] : [])]) : []);
