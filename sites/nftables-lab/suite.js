// The reader's list of test packets with expected verdicts: checking, running, importing and exporting. Pure.
import { evaluate, passes } from "./engine.js?v=7b76a23bcf";
import { NAME_LIMIT, describePacket, makePacket } from "./packet.js?v=7b76a23bcf";

export const MAX_TESTS = 200;
export const MAX_IMPORT = 300_000; // characters
export const FORMAT = "nftables-lab-tests";
export const WANTS = Object.freeze(["accept", "block", "drop", "reject"]);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** One test from outside: { name, want, packet } with a checked packet, or null. */
export function readTest(value) {
  if (!isObject(value) || !WANTS.includes(value.want)) return null;
  const { packet } = makePacket(value.packet);
  if (!packet) return null;
  return { name: typeof value.name === "string" ? value.name.slice(0, NAME_LIMIT) : "", want: value.want, packet };
}
/** The tests as the text of a JSON file. */
export const exportTests = (tests) => `${JSON.stringify({ format: FORMAT, version: 1, tests: tests.map((t) => ({ name: t.name, want: t.want, packet: describePacket(t.packet) })) }, null, 2)}\n`;

/** Reads an exported file: { tests, bad (how many were left out), error: null | "size" | "json" | "format" | "many" }. */
export function importTests(text) {
  const none = (error) => ({ tests: [], bad: 0, error });
  if (typeof text !== "string" || text.length > MAX_IMPORT) return none("size");
  let value;
  try {
    value = JSON.parse(text.replace(/^\ufeff/, ""));
  } catch {
    return none("json");
  }
  if (!isObject(value) || value.format !== FORMAT || value.version !== 1 || !Array.isArray(value.tests)) return none("format");
  if (value.tests.length > MAX_TESTS) return none("many");
  const tests = value.tests.map(readTest);
  return { tests: tests.filter(Boolean), bad: tests.filter((t) => !t).length, error: null };
}

/** "ok", "fail" or "unknown" for a verdict against what was wanted. */
export function judge(verdict, want) {
  if (verdict === "unknown" || verdict === "error") return "unknown";
  if (want === "block") return passes(verdict) === "block" ? "ok" : "fail";
  if (verdict === want) return "ok";
  return verdict === "blocked" && want !== "accept" ? "unknown" : "fail";
}
/**
 * Runs every test: [{ verdict, result, other }]. other: { limits, verdict } if it is another one when the rate limits
 * are used up, or free, or, with limits "gone", when elements with a timeout have ended.
 */
export const runTests = (tests, model, options = {}) =>
  tests.map((t) => {
    const asked = options.limits ?? "free";
    const { verdict, limited, timed } = evaluate(model, t.packet, { ...options, trace: false });
    let other = null;
    if (limited?.length && asked !== "either") {
      const limits = asked === "free" ? "full" : "free";
      const second = evaluate(model, t.packet, { ...options, limits, trace: false }).verdict;
      if (second !== verdict) other = { limits, verdict: second };
    }
    if (timed?.length && !other) {
      const later = evaluate(model, t.packet, { ...options, sets: "gone", trace: false }).verdict;
      if (later !== verdict) other = { limits: "gone", verdict: later };
    }
    return { verdict, result: judge(verdict, t.want), other };
  });
export const tally = (results) => ({ ok: results.filter((r) => r.result === "ok").length, fail: results.filter((r) => r.result === "fail").length, unknown: results.filter((r) => r.result === "unknown").length, total: results.length });
