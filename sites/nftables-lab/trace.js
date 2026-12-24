// Turns the events of a run into rows for the trace and marks for the lines of the text. Pure.
import { fill } from "./format.js?v=7b76a23bcf";
import { partText, reasonText } from "./explain.js?v=7b76a23bcf";
import { passes } from "./engine.js?v=7b76a23bcf";

export const MARKS = Object.freeze({ no: "·", yes: "✓", maybe: "?", accept: "▶", drop: "■", reject: "■", nat: "▶" });
export const MAX_ROWS = 400;
export const chainLabel = (chain) => `${chain.table.fam} ${chain.table.name} · ${chain.name}`;

/** The rule or policy that decided, with the verdict: { line, end, verdict, policy, chain } or null. */
export function decider(result) {
  if (!["accept", "drop", "reject"].includes(result.verdict)) return null;
  const last = result.verdict === "accept" ? [...result.chains].reverse().find((c) => c.decided && !c.decided.policy) ?? result.chains.at(-1) : result.chains.at(-1);
  const by = last?.decided;
  if (!by) return null;
  if (by.policy) return { line: by.policy.policy?.line ?? by.policy.line, end: by.policy.policy?.line ?? by.policy.line, verdict: result.verdict, policy: true, chain: last.chain };
  return { line: by.rule.line, end: by.rule.endLine ?? by.rule.line, verdict: result.verdict, policy: false, nat: by.nat ?? null, chain: by.rule.chain };
}

/** Marks for the text: Map line → { mark, end }. The strongest wins when a rule is tried more than once. */
export function lineMarks(result) {
  const rank = { no: 0, maybe: 1, yes: 2, accept: 3, drop: 3, reject: 3 };
  const out = new Map();
  const put = (line, end, mark) => {
    if (!line) return;
    const old = out.get(line);
    if (!old || rank[mark] > rank[old.mark]) out.set(line, { mark, end: end ?? line });
  };
  for (const e of result.events) if (e.t === "rule") put(e.rule.line, e.rule.endLine, e.r === "yes" && e.cond ? "maybe" : e.r);
  // The line where each base chain ended.
  for (const c of result.chains) {
    const by = c.decided;
    if (!by) continue;
    const kind = by.v;
    if (by.policy) put(by.policy.policy?.line ?? by.policy.line, null, kind);
    else put(by.rule.line, by.rule.endLine, kind);
  }
  return out;
}

/** The trace as groups, one for each base chain: [{ title, hook, chain, skipped, rows: [{ kind, mark, line, depth, text, note }] }]. */
export function traceGroups(result, lang, t) {
  const groups = [];
  let rows = [];
  let count = 0;
  for (const e of result.events) {
    if (e.t === "base" || e.t === "skip") {
      rows = [];
      groups.push({ hook: e.hook, chain: e.chain, skipped: e.t === "skip" ? reasonText({ reason: e.reason, args: {} }, lang) : null, rows });
      continue;
    }
    if (count >= MAX_ROWS) continue;
    count += 1;
    if (e.t === "rule") {
      const at = e.r === "yes" ? -1 : e.stmts.findIndex((p) => p.r === e.r);
      const why = at < 0 ? "" : partText(e.rule.stmts[at], e.stmts[at], lang, t);
      const word = e.r === "no" ? t.noMatch : e.r === "maybe" ? t.maybeMatch : t.match;
      const verdict = e.r !== "no" && e.verdict ? (e.verdict === "?" ? t.anyVerdict : e.verdict) : "";
      const conditional = e.cond && e.r === "yes" ? ` ${t.ifReached}` : "";
      rows.push({ kind: "rule", r: e.r, mark: MARKS[e.r === "yes" && !e.cond && ["accept", "drop", "reject"].includes(e.verdict) ? e.verdict : e.r === "yes" && e.cond ? "maybe" : e.r], line: e.rule.line, depth: e.depth, text: e.rule.text, note: `${word}${conditional}${verdict ? ` → ${verdict}` : ""}${why ? `. ${why}` : ""}` });
    } else if (e.t === "enter") rows.push({ kind: "step", mark: "↳", line: e.chain.line, depth: e.depth, text: "", note: fill(t.enter, { chain: e.chain.name }) });
    else if (e.t === "leave" && e.back) rows.push({ kind: "step", mark: "↩", line: null, depth: e.depth - 1, text: "", note: fill(e.verdict === "goto" ? t.leaveGoto : t.leave, { chain: e.chain.name }) });
    else if (e.t === "policy") rows.push({ kind: "policy", mark: e.cond ? "?" : e.value === "drop" ? MARKS.drop : MARKS.accept, line: e.chain.policy?.line ?? e.chain.line, depth: 0, text: "", note: fill(e.cond ? t.policyIf : t.policyEnd, { policy: e.value ?? "?" }) });
  }
  return { groups, cut: result.cut || count >= MAX_ROWS };
}

/** One sentence that says what decided. */
export function verdictText(result, lang, t) {
  if (result.verdict === "error") return t.verdictErrorWhy;
  if (result.verdict === "unknown") return result.unsure.length ? reasonText(result.unsure[0], lang) : t.verdictUnknownWhy;
  const d = decider(result);
  if (!d) return result.chains.length === 0 ? t.noChains : result.verdict === "accept" ? t.severalAccept : t.severalDrop;
  return fill(d.policy ? t.decidedPolicy : d.nat ? t.decidedNat : t.decidedRule, { line: d.line, chain: d.chain.name, nat: d.nat ?? "" });
}
export const isBlocked = (verdict) => passes(verdict) === "block";
