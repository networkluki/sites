// The line-by-line readers and the security table on the page.
import { explainCmdline } from "./cmdline.js?v=e264f95735";
import { explainUnit } from "./directives.js?v=e264f95735";
import { $, h } from "./dom.js?v=e264f95735";
import { fill } from "./format.js?v=e264f95735";
import { effectText, explainFstab } from "./fstab.js?v=e264f95735";
import { ATTACKS, DEFENCES, HOWTO, PCRS, assess } from "./security.js?v=e264f95735";
import { code } from "./sim-ui.js?v=e264f95735";
import { refs } from "./sections.js?v=e264f95735";

const warnings = (list, lang) => list.map((w) => h("p", { class: "warn" }, h("strong", { text: "⚠ " }), w[lang]));

export function showFstab(text, lang, t) {
  const r = explainFstab(text);
  const box = $("fstab-out");
  if (r.kind === "empty") return box.replaceChildren(h("p", { class: "note", text: t.fstabEmpty }));
  if (r.kind === "comment") return box.replaceChildren(h("p", { text: t.fstabComment }));
  if (r.kind === "error") return box.replaceChildren(h("p", { class: "bad-line" }, h("strong", { text: `${t.readError}: ` }), r.error[lang]));
  return box.replaceChildren(
    h("dl", { class: "fields" }, ...Object.entries(r.fields).flatMap(([key, f]) => [
      h("dt", {}, h("span", { text: `${t.fstabFields[key]}: ` }), h("code", { lang: "en", text: f.raw || t.fstabMissing })),
      h("dd", {}, f.text[lang], key === "opts" && r.options.length ? h("ul", { class: "options" }, ...r.options.map((o) => h("li", {}, h("code", { lang: "en", text: o.raw }), ` ${o.text ? o.text[lang] : t.optionUnknown}`))) : ""),
    ])),
    h("h4", { text: t.fstabEffect }),
    h("p", {}, `${t.fstabUnit}: `, h("code", { lang: "en", text: r.unit }), `. ${effectText(r)[lang]}`),
    ...warnings(r.warnings, lang),
    h("p", { class: "note", text: t.optionCheck }));
}
export function showCmdline(text, lang, t) {
  const r = explainCmdline(text);
  const box = $("cmdline-out");
  if (!r.ok) return box.replaceChildren(h("p", { class: "bad-line" }, h("strong", { text: `${t.readError}: ` }), r.error[lang]));
  if (!r.words.length) return box.replaceChildren(h("p", { class: "note", text: t.cmdlineEmpty }));
  return box.replaceChildren(
    h("dl", { class: "fields" }, ...r.words.flatMap((w) => [
      h("dt", {}, h("code", { lang: "en", text: w.raw }), h("span", { class: "tagged", text: t.who[w.who] })),
      h("dd", {}, h("p", { text: w.text[lang] }), ...(w.warn ? warnings([w.warn], lang) : [])),
    ])),
    h("h4", { text: t.goodToKnow }),
    h("ul", {}, ...r.notes.map((n) => h("li", { text: n[lang] }))));
}
export function showUnitFile(text, lang) {
  $("unitfile-out").replaceChildren(...explainUnit(text).filter((r) => r.kind !== "blank").map((r) =>
    h("li", { class: `u-${r.kind}` }, h("code", { lang: "en", text: r.text.trim() || " " }),
      r.note ? h("p", { class: r.kind === "error" ? "bad-line" : "" }, r.note[lang]) : null,
      ...(r.warn ? warnings([r.warn], lang) : []))));
}

export function buildDefences(t, lang) {
  $("defences").replaceChildren(...DEFENCES.map((d) =>
    h("div", { class: "card defence" },
      h("label", { class: "check" }, h("input", { type: "checkbox", id: `def-${d.id}`, attrs: { "data-defence": d.id, "aria-describedby": `def-${d.id}-text` } }), " ", h("strong", { text: d.name[lang] })),
      h("div", { id: `def-${d.id}-text` }, h("p", {}, h("strong", { text: `${t.does}: ` }), d.what[lang]), h("p", {}, h("strong", { text: `${t.doesNot}: ` }), d.not[lang])),
      h("p", {}, refs(d.src, t)))));
  $("pcr-table").replaceChildren(h("thead", {}, h("tr", {}, ...t.pcrHead.map((x) => h("th", { text: x, attrs: { scope: "col" } })))),
    h("tbody", {}, ...PCRS.map(([n, text]) => h("tr", {}, h("th", { text: n, attrs: { scope: "row" } }), h("td", { text: text[lang] })))));
  $("howto").replaceChildren(...HOWTO.map((s) => h("li", {}, h("p", { text: s.text[lang] }), ...(s.warn ? warnings([s.warn], lang) : []), code(s.cmd))));
}
const ICON = { stopped: "✓", part: "~", open: "✕" };
export function updateSecurity(on, lang, t) {
  for (const d of DEFENCES) {
    $(`def-${d.id}`).checked = on.includes(d.id);
    $(`def-${d.id}`).disabled = Boolean(d.needs) && !on.includes(d.needs);
  }
  const list = assess(on);
  const count = (level) => list.filter((a) => a.level === level).length;
  $("security-sum").textContent = fill(t.securitySum, { stopped: count("stopped"), part: count("part"), open: count("open") });
  $("attacks").replaceChildren(...list.map((a) => h("li", { attrs: { "data-attack": a.id, "data-level": a.level } },
    h("span", { class: `level l-${a.level}` }, h("span", { text: `${ICON[a.level]} `, attrs: { "aria-hidden": "true" } }), t.levels[a.level]),
    h("div", {}, h("h3", { text: ATTACKS.find((x) => x.id === a.id).name[lang] }), h("p", { text: a.text[lang] })))));
}
