// Draws the two parts about images: the overlay and the build.
import { LINES, RECIPE_IDS, EDITS, leaks, tokenVisible } from "./build.js?v=c8717b70ed";
import { $, h } from "./dom.js?v=c8717b70ed";
import { fill, number } from "./format.js?v=c8717b70ed";
import { layersOf, lookup, merged } from "./overlay.js?v=c8717b70ed";
import { FILES } from "./overlaylab.js?v=c8717b70ed";

const short = (digest) => `${digest.slice(0, 19)}…`;
const options = (select, list, chosen) => select.replaceChildren(...list.map(([value, text]) => h("option", { value: String(value), text, selected: String(value) === String(chosen) })));
export { options };

export function buildOverlay(t) {
  options($("file"), FILES.map((path) => [path, path]), $("file").value || FILES[0]);
}
/** Where a file in the merged view comes from, in words. */
const origin = (lab, c, entry, t) => (entry.layer === c.upper ? fill(t.upperOf, { c: c === lab.a ? "A" : "B" }) : fill(t.lowerOf, { n: lab.image.length - lab.image.indexOf(entry.layer) }));

function mergedList(lab, key, t) {
  const c = lab[key];
  return h("ul", { class: "files" }, ...merged(layersOf(c)).filter((e) => e.t === "f").map((e) => h("li", {}, h("code", { text: e.path }), h("span", { class: "why", text: origin(lab, c, e, t) }))));
}
function layerList(lab, layer, t, c = null) {
  const entries = [...layer].filter(([, e]) => e.t !== "d" || e.opaque).sort(([a], [b]) => (a < b ? -1 : 1));
  if (!entries.length) return h("p", { class: "why", text: t.empty });
  const hidden = (path) => (c ? false : [lab.a, lab.b].every((box) => lookup(layersOf(box), path)?.layer !== layer));
  return h("ul", { class: "files" }, ...entries.map(([path, e]) => h("li", { class: e.t === "w" ? "gone" : hidden(path) ? "hid" : "" }, h("code", { text: path }), e.t === "w" ? h("span", { class: "why", text: `✕ ${t.deletedMark}` }) : hidden(path) ? h("span", { class: "why", text: t.hiddenMark }) : null)));
}
export function drawOverlay(lab, event, who, t) {
  for (const button of $("who").children) button.setAttribute("aria-pressed", String(button.dataset.who === who));
  $("ov-log").textContent = fill(t.ovLog[event.kind], { c: event.who ?? "", path: event.path ?? "", n: event.n ?? "", bytes: event.bytes ?? "" });
  $("ov-text").textContent = event.text ?? "";
  $("ov-text").hidden = !event.text;
  $("stack").replaceChildren(
    ...["a", "b"].map((key) => h("div", { class: "layer merged" }, h("h4", { text: fill(t.mergedOf, { c: key.toUpperCase() }) }), mergedList(lab, key, t))),
    ...["a", "b"].map((key) => h("div", { class: "layer upper" }, h("h4", { text: fill(t.upperOf, { c: key.toUpperCase() }) }), layerList(lab, lab[key].upper, t, lab[key]))),
    ...lab.image.map((layer, i) => h("div", { class: "layer lower" }, h("h4", { text: fill(t.lowerOf, { n: lab.image.length - i }) }), layerList(lab, layer, t))),
  );
}

export function buildBuild({ recipeId, ignore }, t) {
  options($("recipe"), RECIPE_IDS.map((id) => [id, t.recipes[id]]), recipeId);
  options($("edit"), EDITS.map((id) => [id, t.edits[id]]), $("edit").value || "none");
  $("ignore").checked = ignore;
}
/** Is the token out in the open, hidden in a layer, or nowhere? */
export const secretState = (result) => (!result?.image ? null : tokenVisible(result) ? "visible" : leaks(result).length ? "hidden" : "clean");

export function drawBuild({ recipe, result }, lang, t) {
  const sum = (mb) => `${number(mb, lang)} MB`;
  $("dockerfile").replaceChildren(
    ...recipe.map((line, i) => {
      const step = result?.steps[i];
      const fixed = LINES[line].kind === "from";
      const state = !step ? "" : step.error === "skipped" ? "skipped" : step.error ? "error" : step.kind === "from" ? "from" : step.kind === "meta" ? "meta" : step.cached ? "cached" : "run";
      const facts = !step || step.error ? [] : [step.layer ? sum(step.layer.mb) : null, step.seconds ? `${step.seconds} s` : null].filter(Boolean);
      const mark = { cached: "↺", run: "▶", error: "✕", skipped: "–", from: "▣", meta: "·" }[state];
      const move = (by, sign, label) => h("button", { type: "button", class: "btn small", disabled: LINES[recipe[i + by]]?.kind === "from" || !recipe[i + by], text: sign, attrs: { "data-move": `${i}:${by}`, "aria-label": fill(label, { line }) } });
      return h("li", { class: `step ${state}` },
        h("code", { text: line }),
        h("span", { class: "step-state", text: state ? `${mark} ${t.stepState[state]}${facts.length ? `, ${facts.join(", ")}` : ""}` : "\u00a0" }),
        fixed ? null : h("span", { class: "moves" }, move(-1, "↑", t.up), move(1, "↓", t.down)));
    }),
  );
  const box = $("build-result");
  // Which layers are open is read from the page before it is drawn again.
  const open = [...box.querySelectorAll("details[open]")].map((d) => d.dataset.n);
  if (!result) {
    box.replaceChildren(h("p", { text: t.notBuilt }));
    return;
  }
  if (!result.image) {
    box.replaceChildren(h("p", { class: "verdict bad", text: `✕ ${fill(t.buildFailed, { why: t.buildErrors[result.error] })}` }));
    return;
  }
  const last = result.steps.findLastIndex((step) => step.kind === "from");
  const layers = result.steps.slice(last).filter((step) => step.layer);
  const counted = result.steps.filter((step) => step.cached !== null);
  const secret = secretState(result);
  box.replaceChildren(
    h("p", { text: fill(t.buildDone, { seconds: number(result.seconds, lang), mb: number(result.mb, lang), layers: layers.length, cached: counted.filter((s) => s.cached).length, steps: counted.length }) }),
    h("p", { class: `verdict ${secret === "clean" ? "good" : "bad"}`, text: `${secret === "clean" ? "✓" : "!"} ${{ clean: t.secretClean, hidden: fill(t.secretHidden, { line: leaks(result)[0] }), visible: t.secretVisible }[secret]}` }),
    h("p", { text: t.layerRest }),
    h("ol", { class: "image-layers" }, ...layers.map((step, i) => h("li", {}, h("details", { open: open.includes(String(i)), attrs: { "data-n": String(i) } },
      h("summary", {}, h("span", {}, h("code", { text: step.line }), h("span", { class: "why", text: `${sum(step.layer.mb)}, ${short(step.layer.digest)}` }))),
      h("p", { class: "why", text: step.layer.digest }),
      h("pre", { class: "code", text: step.layer.entries.map(([path, text]) => (text === null ? `✕ ${fill(t.layerGone, { path })}` : path.endsWith("/") ? path : `${path}\n    ${text.trim()}`)).join("\n") }))))),
    h("p", { class: "why", text: `${t.imageId}: ${result.image.manifest.digest}` }),
  );
}
