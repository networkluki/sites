// Turns codes from the parser, the engine and the review into sentences. Pure.
import { formatAddress } from "./addr.js?v=7b76a23bcf";
import { duration, fill, visible } from "./format.js?v=7b76a23bcf";
import { ERRORS, FINDINGS, REASONS } from "./messages.js?v=7b76a23bcf";
import { CT_STATES, CT_STATUS, TCP_FLAGS, TYPES, bitNames, nameOf } from "./names.js?v=7b76a23bcf";
import { protoName } from "./packet.js?v=7b76a23bcf";

const shown = (args) => Object.fromEntries(Object.entries(args ?? {}).map(([k, v]) => [k, visible(v)]));

/** What nft would say about an error, in words. */
export function errorText(e, lang, t) {
  const args = shown(e.args);
  if (args.what && Object.hasOwn(t.things, args.what)) args.what = t.things[args.what];
  const parts = [fill(ERRORS[lang][e.code] ?? e.code, args)];
  if (args.hint && args.hint !== args.got) parts.push(fill(t.didYouMean, args));
  else if (args.list && !(ERRORS.en[e.code] ?? "").includes("{list}")) parts.push(fill(t.choices, args));
  return parts.join(" ");
}
/** Why the page does not follow something, or cannot give a verdict. */
export const reasonText = ({ reason, args, line }, lang) => fill(REASONS[lang][reason] ?? reason, shown({ line: args?.line ?? line, ...args }));

/** Ranges of ports as text: "53, 1000–1023". */
export const portRanges = (ranges, max = 6) => `${ranges.slice(0, max).map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(", ")}${ranges.length > max ? ", …" : ""}`;

/** { title, why } for a finding. */
export function findingText(f, lang, t) {
  const words = FINDINGS[lang][f.code];
  const args = shown({ line: f.line, ...f.args });
  if (f.code === "version") args.reason = reasonText({ reason: f.args.reason, args: f.args }, lang);
  else if (f.args.reason) args.reason = reasonText(f.args.reason, lang);
  if (f.args.sports) args.sports = portRanges(f.args.sports);
  if (f.args.share) args.share = new Intl.NumberFormat(lang, { style: "percent", maximumSignificantDigits: 2 }).format(f.args.share);
  if (f.args.parts) args.parts = f.args.parts.map((name) => t.near[name]).join(" ");
  if (f.args.after) args.after = duration(f.args.after);
  if (f.args.rest) args.rest = t.rest[f.args.rest] ?? t.near[f.args.rest];
  if (f.args.topics) args.topics = f.args.topics.map((name) => t.topics[name]).join(", ");
  if (f.code === "lockout") args.step = t.lockout[f.args.step];
  if (f.code === "partialSsh") args.now = fill(t.readable[f.args.state], args);
  const extra = f.code === "shadowed" && f.args.by.length ? ` ${fill(t.shadowedBy, { lines: f.args.by.join(", ") })}` : "";
  if (f.code === "lockout" && !f.certain) return { title: words.title, why: [fill(f.severity === "danger" ? t.readable.blocked : t.lockoutUnsure, args), f.severity === "danger" ? args.step : args.reason].filter(Boolean).join(" ") };
  return { title: fill(words.title, args), why: (fill(words.why, args) + extra).trim().replace(/ {2,}/g, " ") };
}

/** A value from a packet in the words of nft. */
export function valueText(type, value, t) {
  if (value === undefined || value === null || typeof value === "object") return t.unknownValue;
  if (value === "") return t.noInterface;
  const info = TYPES[type];
  if (info?.fam) return formatAddress(info.fam, value);
  if (type === "inet_proto") return protoName(value);
  if (type === "ct_state") return bitNames(CT_STATES, value);
  if (type === "ct_status") return bitNames(CT_STATUS, value);
  if (type === "tcp_flag") return value ? bitNames(TCP_FLAGS, value) : t.noFlags;
  if (typeof value === "string") return visible(value, 16);
  return info?.names ? nameOf(type, value) : String(value);
}
/** Why a part of a rule did not match, or could not be judged. part: { r, why }, stmt: the statement it belongs to. */
export function partText(stmt, part, lang, t) {
  const { why } = part;
  if (!why) return "";
  if (why.dep) {
    const name = (v) => (why.dep === "proto" ? protoName(v) : v === 2 ? "IPv4" : "IPv6");
    return fill(t.packetIs, { got: name(why.got), want: name(why.want) });
  }
  if (why.noTrack) return t.noTrack;
  if (why.limit) return t.byLimit;
  if (why.set) return fill(t.setChanged, { name: visible(why.set) });
  if (why.reason) return reasonText(why, lang);
  if (why.raw && stmt?.fields) return stmt.fields.map((f, i) => fill(t.fieldIs, { field: f.key, value: valueText(f.type, why.raw[i], t) })).join(", ");
  return "";
}
