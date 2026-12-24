// Draws the reader's tests and the result of a comparison.
import { formatAddress } from "./addr.js?v=7b76a23bcf";
import { groups } from "./compare.js?v=7b76a23bcf";
import { $, h } from "./dom.js?v=7b76a23bcf";
import { fill, visible } from "./format.js?v=7b76a23bcf";
import { NAME_LIMIT, describePacket, protoName, stateOf } from "./packet.js?v=7b76a23bcf";
import { WANTS, tally } from "./suite.js?v=7b76a23bcf";

/** A packet in one line: "in eth0 · tcp 203.0.113.77 → 192.0.2.10:443 · syn · new". */
export function packetLine(p, t) {
  const d = describePacket(p);
  const to = p.fam === 6 && p.dport !== undefined ? `[${formatAddress(6, p.daddr)}]:${p.dport}` : `${formatAddress(p.fam, p.daddr)}${p.dport !== undefined ? `:${p.dport}` : ""}`;
  const way = { in: fill(t.wayIn, { iif: p.iif }), out: fill(t.wayOut, { oif: p.oif }), fwd: `${p.iif} → ${p.oif}`, lo: "lo" }[p.path];
  return visible([way, `${protoName(p.proto)} ${formatAddress(p.fam, p.saddr)} → ${to}`, d.icmpType ?? null, d.flags === "" ? t.withoutFlags : (d.flags ?? null), stateOf(p), p.mark ? `mark ${p.mark}` : null].filter(Boolean).join(" · "), 160);
}

export function buildTests(tests, t) {
  $("test-list").replaceChildren(
    ...tests.map((test, i) => {
      const name = visible(test.name) || packetLine(test.packet, t);
      const want = h("select", { id: `want-${i}`, attrs: { "aria-label": fill(t.test.wantLabel, { name }) } }, ...WANTS.map((w) => h("option", { value: w, text: t.wants[w] })));
      want.value = test.want;
      return h("li", { class: "card test", attrs: { "data-test": String(i) } },
        h("input", { type: "text", class: "test-name", value: test.name, maxLength: NAME_LIMIT, id: `name-${i}`, attrs: { "aria-label": t.test.nameLabel, autocomplete: "off" } }),
        h("p", { class: "note test-packet", text: packetLine(test.packet, t) }),
        h("label", { class: "want" }, h("span", { text: t.test.want }), want),
        h("p", { class: "got" }, h("span", { class: "got-word" }), h("strong", { class: "got-result" })),
        h("p", { class: "note got-other", attrs: { hidden: "" } }),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn small", text: t.test.load, attrs: { "data-load": String(i), "aria-label": fill(t.test.loadLabel, { name }) } }),
          h("button", { type: "button", class: "btn small", text: t.test.remove, attrs: { "data-remove": String(i), "aria-label": fill(t.test.removeLabel, { name }) } })));
    }),
  );
}
/** Writes the results into the rows that are already there. */
export function showResults(tests, results, t) {
  for (const [i, r] of results.entries()) {
    const row = document.querySelector(`[data-test="${i}"]`);
    if (!row) continue;
    row.dataset.result = r.result;
    row.querySelector(".got-word").textContent = `${t.test.got}: ${t.verdictWord[r.verdict]} `;
    row.querySelector(".got-result").textContent = t.test[r.result];
    const other = row.querySelector(".got-other");
    other.hidden = !r.other;
    other.textContent = r.other ? `${t.whenLimits[r.other.limits]}: ${t.verdictWord[r.other.verdict]}` : "";
  }
  $("tests-tally").textContent = tests.length ? fill(t.testsTally, tally(results)) : t.testsEmpty;
  for (const id of ["export-tests", "remove-all"]) $(id).disabled = tests.length === 0;
}

export function showChanges(changed, limits, t) {
  const list = groups(changed);
  $("change-list").replaceChildren(
    ...list.slice(0, 60).map((g) => {
      const [first] = g.items;
      return h("li", { class: "card change", attrs: { "data-after": g.after } },
        h("p", {}, h("strong", { text: fill(t.change, { before: t.verdictWord[g.before], after: t.verdictWord[g.after] }) })),
        h("p", { text: packetLine(first.packet, t) }),
        g.limits !== limits ? h("p", { class: "note", text: t.whenLimits[g.limits] }) : null,
        first.name ? h("p", { class: "note", text: fill(t.fromTest, { name: visible(first.name) }) }) : null,
        g.items.length > 1 ? h("p", { class: "note", text: fill(t.andMore, { n: g.items.length - 1 }) }) : null,
        h("button", { type: "button", class: "btn small", text: t.test.load, attrs: { "data-change": String(changed.indexOf(first)), "aria-label": fill(t.test.loadLabel, { name: packetLine(first.packet, t) }) } }));
    }),
    ...(list.length > 60 ? [h("li", { text: fill(t.moreItems, { n: list.length - 60 }) })] : []),
  );
}
