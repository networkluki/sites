// Draws the review: the findings, the open ports and the steps of the rollout.
import { $, h } from "./dom.js?v=7b76a23bcf";
import { findingText, portRanges } from "./explain.js?v=7b76a23bcf";
import { FIXES } from "./fixes.js?v=7b76a23bcf";
import { fill, visible } from "./format.js?v=7b76a23bcf";
import { lineButton } from "./labview.js?v=7b76a23bcf";
import { rollout } from "./rollout.js?v=7b76a23bcf";

/** Which suggestion shows its lines as a replacement instead of an addition. */
const INSTEAD = new Set(["listNot", "statusBit", "byName", "sshFrom", "replies", "flagMask", "l4proto"]);
const MAX_FINDINGS = 80;

function finding(f, settings, lang, t) {
  const { title, why } = findingText(f, lang, t);
  const fix = f.fix ? FIXES[f.fix] : null;
  const head = h("p", { class: "finding-head" }, h("strong", { class: "severity", text: `${{ danger: "■", warn: "▲", info: "●" }[f.severity]} ${t.severity[f.severity]}` }), " ", h("span", { class: "surety", text: f.certain ? t.certain : t.possible }), " ", f.line ? lineButton(f.line, null, null, t) : null);
  return h("li", { class: "card finding", attrs: { "data-severity": f.severity, "data-code": f.code } }, head, h("h3", { text: title }), h("p", { text: why }), fix ? h("p", { class: "note" }, `${t.fixTitle}. ${INSTEAD.has(f.fix) ? t.fixAt.instead : f.place ? fill(t.fixAt.chain, { name: visible(f.place.name), hook: f.place.hook, line: f.place.line }) : t.fixAt[fix.at]}`) : null, fix ? h("pre", { class: "code", tabIndex: 0 }, h("code", { text: fix.code(settings, f.args, f.with) })) : null);
}

export function showReview(review, model, settings, lang, t) {
  const list = $("finding-list");
  const open = $("open-box");
  if (model.status === "error" || (model.empty && !model.taint.length)) {
    $("review-count").textContent = model.empty && model.status !== "error" ? t.state.empty : t.reviewError;
    list.replaceChildren();
    open.hidden = true;
    return;
  }
  const { findings } = review;
  const n = (severity) => findings.filter((f) => f.severity === severity).length;
  $("review-count").textContent = fill(t.reviewCount, { danger: n("danger"), warn: n("warn"), info: n("info") });
  list.replaceChildren(...findings.slice(0, MAX_FINDINGS).map((f) => finding(f, settings, lang, t)), ...(findings.length > MAX_FINDINGS ? [h("li", { text: fill(t.moreItems, { n: findings.length - MAX_FINDINGS }) })] : []));
  open.hidden = review.open === null;
  if (review.open === null) return;
  $("open-intro").textContent = (model.taint.length ? `${fill(t.openPartial, { line: model.taint[0].line })} ` : "") + (review.open.who.length ? fill(t.openIntro, { iif: visible(settings.iif || "eth0"), who: review.open.who.join(" / ") }) : "");
  // The same ports over IPv4 and IPv6 share a line. Those that only addresses in the rules may reach come last.
  const lines = new Map();
  const { ranges } = review.open;
  for (const r of [...ranges.filter((x) => x.kind !== "named"), ...ranges.filter((x) => x.kind === "named")]) {
    const key = JSON.stringify([r.proto, r.from, r.to, r.kind, r.choose, r.sports]);
    if (!lines.has(key)) lines.set(key, { ...r, fams: [] });
    lines.get(key).fams.push(r.fam === 4 ? "IPv4" : "IPv6");
  }
  const whom = (r) => {
    const choices = [r.choose !== "sport" && t.openChoose[r.choose], r.sports && fill(t.openChoose.sport, { sports: portRanges(r.sports) })];
    return r.kind === "trick" ? choices.filter(Boolean).join(", ") : { some: t.openSome, group: t.openGroup, named: r.proto === "udp" ? t.openNamedUdp : t.openNamed, unknown: t.openUnknown }[r.kind];
  };
  const text = (r) => `${r.proto.toUpperCase()} ${r.from === 0 && r.to === 65535 ? t.openAll : portRanges([[r.from, r.to]])} (${r.fams.join(", ")})${r.kind === "pass" ? "" : `: ${whom(r)}`}`;
  const shown = [...lines.values()].slice(0, 60);
  const { upTo, strangers } = review.open;
  const more = [
    lines.size > shown.length ? fill(t.moreItems, { n: lines.size - shown.length }) : "",
    upTo < 65535 ? fill(t.openCut, { port: upTo }) : "",
    strangers ? "" : t.openStranger,
    t.openOther,
  ].filter(Boolean);
  const none = upTo === 65535 && strangers && !model.taint.length && ranges.every((r) => r.kind === "named") ? [h("li", { text: t.openNone })] : [];
  $("open-list").replaceChildren(...none, ...shown.map((r) => h("li", { text: text(r) })), ...more.map((note) => h("li", { class: "note", text: note })));
}

/** The steps, or nothing while nft would refuse the text. */
export function showRollout(text, model, settings, t) {
  const why = model.status === "error" ? t.rolloutError : model.empty && !model.flush && !model.taint.length ? t.rolloutEmpty : null;
  $("rollout-scope").textContent = why ?? (model.flush ? t.rolloutWhole : t.rolloutPart);
  $("step-list").replaceChildren(
    ...(why ? [] : rollout(text, settings, t.say)).map((s) => {
      const words = t.steps[s.id];
      return h("li", { class: "card", attrs: { "data-step": s.id } }, h("h3", { text: words.name }), h("p", { text: words.why }), h("p", { class: "note", text: t.where[s.where] }), h("pre", { class: "code", tabIndex: 0 }, h("code", { text: s.lines.join("\n") })), h("button", { type: "button", class: "btn", text: t.copy, attrs: { "data-copy": s.id, "aria-label": fill(t.copyLabel, { step: words.name }) } }));
    }),
  );
}
