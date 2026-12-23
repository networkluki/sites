// Shared pieces of the page: the evidence labels, the references to sources and lists of statements.
import { h, s } from "./dom.js?v=655997b2db";
import { evidenceOf } from "./evidence.js?v=655997b2db";
import { fill } from "./format.js?v=655997b2db";
import { UI } from "./i18n.js?v=655997b2db";
import { sourceNumber } from "./sources.js?v=655997b2db";

/** The shape of a label. */
export function mark(id) {
  const e = evidenceOf(id);
  return s("svg", { viewBox: "0 0 16 16", class: `mark${e.line ? " mark-line" : e.hollow ? " mark-hollow" : ""}`, "aria-hidden": "true", focusable: "false" }, s("path", { d: e.shape }));
}
/** One label: shape and word. */
export const label = (id, lang) => h("span", { class: `tag tag-${id}`, attrs: { "data-ev": id } }, mark(id), h("span", { text: evidenceOf(id)[lang] }));
/** Links to the list of sources: [1] [2]. */
export const refs = (sources, lang) =>
  sources.map((id) => h("a", { class: "ref", href: `#src-${id}`, text: `[${sourceNumber(id)}]`, attrs: { "aria-label": fill(UI[lang].sourceLabel, { n: sourceNumber(id) }) } }));
/** Labels, remarks and sources of anything that has evidence and sources. */
export const tags = (item, lang) => [
  ...item.evidence.map((id) => label(id, lang)),
  ...(item.open ? [h("span", { class: "remark", text: `? ${UI[lang].disputed}` })] : []),
  ...(item.memory ? [h("span", { class: "remark", text: `* ${UI[lang].fromMemory}` })] : []),
  h("span", { class: "refs" }, ...refs(item.sources, lang)),
];
export const claimItem = (claim, lang, tag = "li") =>
  h(tag, { class: `claim${claim.near ? "" : " far"}`, attrs: { "data-claim": claim.id } }, h("p", { class: "claim-text", text: claim[lang] }), h("p", { class: "tags" }, ...tags(claim, lang)));
export const allowed = (items, only) => (only ? items.filter((c) => c.near) : items);
/** Fills a list with statements; an empty list is hidden. */
export function fillClaims(list, claims, { lang, only }) {
  const shown = allowed(claims, only);
  list.replaceChildren(...shown.map((c) => claimItem(c, lang)));
  list.hidden = shown.length === 0;
}
/** A row of buttons where one is chosen. */
export function choices(host, items, chosen, onPick, attribute) {
  host.replaceChildren(
    ...items.map(({ id, text, sub }) => {
      const button = h("button", { type: "button", class: "btn choice", attrs: { "aria-pressed": String(id === chosen), [attribute]: id } }, h("span", { text }), sub ? h("small", { text: sub }) : null);
      button.addEventListener("click", () => onPick(id));
      return button;
    }),
  );
}
export const press = (host, attribute, chosen) => {
  for (const button of host.querySelectorAll(`[${attribute}]`)) button.setAttribute("aria-pressed", String(button.getAttribute(attribute) === chosen));
};
export function fillTable(table, head, rows) {
  table.replaceChildren(
    h("thead", {}, h("tr", {}, ...head.map((text) => h("th", { text, attrs: { scope: "col" } })))),
    h("tbody", {}, ...rows.map((cells) => h("tr", {}, ...cells.map((cell, i) => (i === 0 ? h("th", { attrs: { scope: "row" } }, cell) : h("td", {}, cell)))))),
  );
}
