// The dependency explorer on the page: runs the engine on the text and shows the result.
import { $, h } from "./dom.js?v=e264f95735";
import { brief, fill } from "./format.js?v=e264f95735";
import { drawGraph, layout } from "./graph.js?v=e264f95735";
import { PRESETS } from "./unit-presets.js?v=e264f95735";
import { RELATIONS, criticalChain, parseUnits, planStart, relationsOf, runPlan } from "./units.js?v=e264f95735";

/** Runs the text: everything the page needs to know about it. */
export function analyse(text, goal) {
  const { units, errors } = parseUnits(text);
  const plan = planStart(units, goal);
  const runs = runPlan(units, plan);
  const chain = plan.ok ? criticalChain(plan, runs, goal) : [];
  const links = [];
  for (const [kind, map] of [["wants", plan.graph.wants], ["requires", plan.graph.requires], ["after", plan.graph.after]]) for (const [from, set] of map) for (const to of set) if (units.has(to)) links.push({ from, to, kind });
  return { units, errors, plan, runs, chain, links, goal };
}

const list = (names) => names.join(" → ");
export function planText(a, lang, t) {
  const { plan, runs, goal } = a;
  const { path, deleted } = plan.cycles[0] ?? { path: [], deleted: null };
  if (plan.error === "noGoal") return a.units.size ? fill(t.planNoGoal, { goal }) : t.unitErrors.empty;
  if (plan.error === "missing") return fill(t.planMissing, { goal });
  if (plan.error === "cycle") return fill(t.planCycleFatal, { path: list(plan.cycles.at(-1).path) });
  const end = runs.get(goal);
  if (end.result !== "done") return fill(t.planFailed, { goal, name: [...runs].find(([, r]) => r.result === "failed")?.[0] ?? "?" });
  const time = brief(end.end, lang);
  if (deleted) return fill(t.planCycle, { path: list(path), name: deleted, goal, time });
  return fill(t.planOk, { goal, time, n: runs.size });
}
function resultOf(a, name, lang, t) {
  const run = a.runs.get(name);
  if (!run) return { cls: "off", text: a.plan.removed.includes(name) ? t.results.removed : t.results.unused };
  if (run.result === "dependency") return { cls: "bad", text: t.results.dependency };
  if (run.result === "failed") return { cls: "bad", text: fill(t.results.failed, { time: brief(run.end, lang) }) };
  return run.quick ? { cls: "early", text: fill(t.results.early, { time: brief(run.ready, lang) }) } : { cls: "ok", text: fill(t.results.done, { time: brief(run.ready, lang) }) };
}

export function buildPresets(lang, t) {
  $("preset").replaceChildren(...PRESETS.map((p) => h("option", { value: p.id, text: p.name[lang] })));
  $("dep-kind").replaceChildren(...RELATIONS.map((r) => h("option", { value: r, text: `${r}=` })));
  $("legend").replaceChildren(...["requires", "wants", "after", "off"].map((k) => h("li", {}, h("span", { class: `key key-${k}`, attrs: { "aria-hidden": "true" } }), t.legend[k])));
}
/** Keeps the chosen unit in the two lists if it still exists. */
function fillUnits(id, names) {
  const select = $(id);
  const old = select.value;
  if ([...select.options].map((o) => o.value).join() === names.join()) return;
  select.replaceChildren(...names.map((n) => h("option", { value: n, text: n })));
  if (names.includes(old)) select.value = old;
}

export function showUnits(a, selected, lang, t) {
  const names = [...a.units.keys()];
  $("unit-errors").replaceChildren(...a.errors.map((e) => h("li", { text: fill(t.unitErrors[e.code], e) })));
  $("unit-text").setAttribute("aria-invalid", String(a.errors.length > 0));
  fillUnits("dep-from", names);
  fillUnits("dep-to", names);
  if (names.length > 1 && $("dep-to").selectedIndex === $("dep-from").selectedIndex) $("dep-to").selectedIndex = ($("dep-from").selectedIndex + 1) % names.length;
  $("dep-add").disabled = names.length < 2;

  const text = planText(a, lang, t);
  if ($("plan").textContent !== text) $("plan").textContent = text;
  $("plan").dataset.how = !a.plan.ok || a.runs.get(a.goal)?.result !== "done" ? "bad" : a.plan.cycles.length ? "warn" : "ok";

  const scale = Math.max(1, ...[...a.runs.values()].map((r) => r.ready));
  const order = [...a.runs].sort((x, y) => (x[1].start ?? x[1].end) - (y[1].start ?? y[1].end) || x[1].ready - y[1].ready).map(([n]) => n);
  const rows = [...order, ...names.filter((n) => !a.runs.has(n))];
  $("timeline").replaceChildren(...rows.map((name) => {
    const run = a.runs.get(name);
    const result = resultOf(a, name, lang, t);
    const bar = h("span", { class: `bar bar-${result.cls}` });
    if (run && run.start !== null) {
      bar.style.setProperty("--from", `${(run.start / scale) * 100}%`);
      bar.style.setProperty("--to", `${(Math.max(run.end, run.ready) / scale) * 100}%`);
    } else bar.hidden = true;
    return h("li", {}, h("button", { type: "button", class: "unit-row", attrs: { "data-unit": name, "aria-pressed": String(name === selected) } },
      h("span", { class: "unit-name", lang: "en", text: name }),
      h("span", { class: "track", attrs: { "aria-hidden": "true" } }, bar),
      h("span", { class: `unit-result r-${result.cls}`, text: result.text })));
  }));
  showUnit(a, selected, t);
  drawPicture(a, selected, lang, t);
}
export function showUnit(a, selected, t) {
  const box = $("unit-info");
  if (!selected || !a.units.has(selected)) return box.replaceChildren(h("p", { class: "note", text: t.unitInfoEmpty }));
  const r = relationsOf(a.plan, selected);
  const auto = (kind, from, to) => a.plan.graph.automatic.some((x) => x.kind === kind && x.from === from && x.to === to);
  const words = (key) => {
    const kind = { requires: "Requires", requiredBy: "Requires", after: "After", before: "After" }[key];
    const flip = ["requiredBy", "before", "wantedBy"].includes(key);
    if (!r[key].length) return [h("span", { class: "note", text: t.none })];
    return r[key].flatMap((name, i) => [i ? ", " : "", h("span", { lang: "en", text: name }), kind && (flip ? auto(kind, name, selected) : auto(kind, selected, name)) ? h("span", { class: "note", text: ` (${t.automatic})` }) : ""]);
  };
  const missing = a.plan.graph.missing.filter((m) => m.from === selected).map((m) => m.to);
  return box.replaceChildren(h("h4", { lang: "en", text: selected }), h("p", { text: a.units.get(selected).description }),
    h("dl", { class: "relations" }, ...Object.keys(t.relations).flatMap((key) => [h("dt", { text: t.relations[key] }), h("dd", {}, ...words(key))])),
    missing.length ? h("p", { class: "note", text: fill(t.missingUnits, { list: [...new Set(missing)].join(", ") }) }) : "");
}
export function drawPicture(a, selected, lang, t) {
  const box = $("graph");
  const width = box.clientWidth;
  if (!width || !a.units.size) return box.replaceChildren();
  const names = [...a.units.keys()];
  const waves = a.plan.ok ? a.plan.waves : [];
  const off = names.filter((n) => !a.plan.jobs.has(n));
  const picture = layout(waves, off, a.links, width);
  return box.replaceChildren(drawGraph(picture, a.runs, a.units.has(selected) ? selected : null, fill(t.graphLabel, { n: names.length }), lang));
}
