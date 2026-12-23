// The rule table and the form for one rule. Both only read the rules and hand a new set back.
import { $, h } from "./dom.js?v=37851ccf2d";
import { fill } from "./format.js?v=37851ccf2d";
import { CT, ICMP_TYPES, LIMIT_BY, LIMIT_MAX, MAX_RULES, PER, PROTOS, SRC, VERDICTS, formatPorts, makeRule, parsePorts, ruleText } from "./rules.js?v=37851ccf2d";

export function buildRules(config, editing, t) {
  const small = (act, i, sign, label, disabled = false) => h("button", { type: "button", class: "btn small", text: sign, disabled, attrs: { "data-act": act, "data-rule": String(i), "aria-label": fill(label, { n: i + 1 }), title: fill(label, { n: i + 1 }) } });
  const rows = config.rules.map((rule, i) =>
    h("tr", { class: i === editing ? "editing" : "", attrs: { "data-line": `input:${i}` } },
      h("th", { text: String(i + 1), attrs: { scope: "row" } }),
      h("td", {}, h("code", { text: ruleText(rule, i) })),
      h("td", { class: "hits", attrs: { "data-hits": String(i) } }),
      h("td", { class: "acts" }, small("edit", i, "✎", t.edit), small("up", i, "↑", t.up, i === 0), small("down", i, "↓", t.down, i === config.rules.length - 1), small("remove", i, "✕", t.remove))));
  $("rule-table").replaceChildren(
    h("thead", {}, h("tr", {}, ...["#", t.ruleCol, t.hitsCol, t.actionsCol].map((text) => h("th", { text, attrs: { scope: "col" } })))),
    h("tbody", {}, ...rows, h("tr", { class: "policy-row", attrs: { "data-line": "input:policy" } }, h("th", { text: "–", attrs: { scope: "row" } }), h("td", {}, config.rules.length ? "" : `${t.noRules} `, h("code", { text: `policy ${config.policy}` })), h("td", { class: "hits", attrs: { "data-hits": "policy" } }))));
  $("policy").value = config.policy;
  $("add-rule").disabled = config.rules.length >= MAX_RULES;
}
export function updateHits(kernel, hit, t) {
  for (const cell of document.querySelectorAll("[data-hits]")) {
    const key = cell.dataset.hits;
    const text = fill(t.hits, { n: key === "policy" ? kernel.hits.policy : kernel.hits.input[Number(key)] });
    if (cell.textContent !== text) cell.textContent = text;
  }
  for (const node of document.querySelectorAll("[data-line]")) node.classList.toggle("hit", hit.has(node.dataset.line));
}

/** Moves, removes or adds a rule: { rules, focus } with the index that should be selected afterwards. Pure. */
export function changeRules(rules, act, i) {
  const next = [...rules];
  if (act === "add" && next.length < MAX_RULES) {
    // Before a last rule that only counts, so that the new rule comes in front of it.
    const at = next.length && next.at(-1).verdict === "none" ? next.length - 1 : next.length;
    next.splice(at, 0, makeRule({ proto: "tcp", ports: [8080], verdict: "accept" }));
    return { rules: next, focus: at };
  }
  if (act === "remove") {
    next.splice(i, 1);
    return { rules: next, focus: null };
  }
  const to = act === "up" ? i - 1 : act === "down" ? i + 1 : i;
  if (to !== i && next[to] && next[i]) [next[i], next[to]] = [next[to], next[i]];
  return { rules: next, focus: next[to] ? to : i };
}

const SELECTS = { proto: PROTOS, src: SRC, icmp: ICMP_TYPES, ct: CT, verdict: VERDICTS };
const field = (id, label, control, hint = null) => h("div", { attrs: { "data-field": id } }, h("label", { htmlFor: control.id, text: label }), control, hint);

/** Builds the form for rule number `index`; onChange(rule) is called with every valid change. */
export function buildEditor(rule, index, t, onChange) {
  const form = $("editor");
  let current = rule;
  form.hidden = false;
  const select = (id, values, words) => h("select", { id: `f-${id}` }, ...values.map((v) => h("option", { value: v, text: words[v] })));
  const check = (id, label) => h("label", { class: "check", attrs: { "data-field": id } }, h("input", { type: "checkbox", id: `f-${id}` }), " ", h("span", { text: label }));
  const number = (id) => h("input", { type: "number", id: `f-${id}`, min: "1", max: String(LIMIT_MAX), step: "1", attrs: { inputmode: "numeric", "aria-describedby": "f-error" } });
  const error = h("p", { class: "error", id: "f-error", attrs: { role: "alert" } });
  form.replaceChildren(
    h("h3", { id: "editor-title", tabIndex: -1, text: fill(t.editorTitle, { n: index + 1 }) }),
    h("div", { class: "grid" },
      ...["proto", "ports", "icmp", "src", "ct", "verdict"].map((id) =>
        id === "ports" ? field(id, t.f.ports, h("input", { type: "text", id: "f-ports", maxLength: 80, autocomplete: "off", attrs: { "aria-describedby": "f-ports-hint f-error" } }), h("span", { class: "note", id: "f-ports-hint", text: t.portsHint })) : field(id, t.f[id], select(id, SELECTS[id], t.opt[id])))),
    h("div", { class: "row" }, check("iif", t.f.iif), check("counter", t.f.counter), check("limit", t.f.limit)),
    h("div", { class: "grid", id: "limit-fields" },
      field("over", t.f.over, select("over", ["no", "yes"], t.opt.over)), field("n", t.f.n, number("n")), field("per", t.f.per, select("per", PER, t.opt.per)), field("burst", t.f.burst, number("burst")), field("by", t.f.by, select("by", LIMIT_BY, t.opt.by))),
    error,
  );
  const show = () => {
    for (const id of Object.keys(SELECTS)) $(`f-${id}`).value = current[id];
    $("f-ports").value = formatPorts(current.ports);
    $("f-iif").checked = current.iif === "lo";
    $("f-counter").checked = current.counter;
    $("f-counter").disabled = current.verdict === "none";
    $("f-limit").checked = Boolean(current.limit);
    $("limit-fields").hidden = !current.limit;
    if (current.limit) {
      const l = current.limit;
      for (const [id, value] of [["over", l.over ? "yes" : "no"], ["n", l.n], ["per", l.per], ["burst", l.burst], ["by", l.by]]) $(`f-${id}`).value = String(value);
    }
    form.querySelector('[data-field="ports"]').hidden = !["tcp", "udp"].includes(current.proto);
    form.querySelector('[data-field="icmp"]').hidden = !["icmp", "icmpv6"].includes(current.proto);
    $("f-icmp").querySelector('option[value="nd"]').disabled = current.proto !== "icmpv6";
  };
  show();
  form.onsubmit = (event) => event.preventDefault();
  form.onchange = (event) => {
    const input = event.target;
    const id = input.id.replace(/^f-/, "");
    const parts = { ...current };
    let wrong = null;
    if (id === "ports") {
      parts.ports = parsePorts(input.value);
      if (!parts.ports) wrong = t.badPorts;
    } else if (id === "iif") parts.iif = input.checked ? "lo" : "any";
    else if (id === "counter") parts.counter = input.checked;
    else if (id === "limit") parts.limit = input.checked ? { over: false, n: 5, per: "second", burst: 5, by: "all" } : null;
    else if (id === "n" || id === "burst") {
      const n = /^\d{1,5}$/.test(input.value) ? Number(input.value) : 0;
      if (n < 1 || n > LIMIT_MAX) wrong = t.badNumber;
      parts.limit = { ...current.limit, [id]: n };
    } else if (["over", "per", "by"].includes(id)) parts.limit = { ...current.limit, [id]: id === "over" ? input.value === "yes" : input.value };
    else if (Object.hasOwn(SELECTS, id)) parts[id] = input.value;
    else return;
    error.textContent = wrong ?? "";
    if (wrong) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
    if (wrong) return;
    current = makeRule(parts);
    for (const other of form.querySelectorAll("[aria-invalid]")) other.removeAttribute("aria-invalid");
    show();
    onChange(current);
  };
}
