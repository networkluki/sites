// "Body in numbers" on the page. What is written stays in the form; it is saved only when the box
// is ticked, and it never goes into the address.
import { $, h, setText } from "./dom.js?v=6dd9f9a108";
import { count, fill, fixed, range, sig } from "./format.js?v=6dd9f9a108";
import { BREATHS, FIELDS, FORMULAS, LIMITS, PULSE, estimate, readNumber } from "./numbers.js?v=6dd9f9a108";
import { refs } from "./sections.js?v=6dd9f9a108";
import { VIEW_SOURCES } from "./sources.js?v=6dd9f9a108";
import { formatNumbers } from "./storage.js?v=6dd9f9a108";

const EXAMPLES = Object.freeze({ age: "35", height: "172", weight: "68" });
/** How each result is written. */
const FORMAT = Object.freeze({
  beatsTotal: (v, lang) => count(v, lang), breathsTotal: (v, lang) => count(v, lang), pulse: (v, lang) => fixed(v, lang), beatsDay: (v, lang) => count(v, lang), breathRate: (v, lang) => fixed(v, lang), breathsDay: (v, lang) => count(v, lang),
  airDay: (v, lang) => count(v, lang), blood: (v, lang) => fixed(v, lang, 1), round: (v, lang) => sig(v, lang, 1), skin: (v, lang) => fixed(v, lang, 1), femur: (v, lang) => fixed(v, lang),
});

export function makeNumbers(ctx) {
  const input = (field) => $(`n-${field}`);
  const texts = () => ({ ...Object.fromEntries(FIELDS.map((f) => [f, input(f).value.trim()])), formula: $("n-formula").value });

  function update() {
    const { t, lang } = ctx;
    const values = {};
    for (const field of FIELDS) {
      const { value, error } = readNumber(input(field).value, field);
      values[field] = value;
      setText($(`n-${field}-error`), error ? fill(t.errors[error], { ...LIMITS[field], example: EXAMPLES[field] }) : "");
      if (error) input(field).setAttribute("aria-invalid", "true");
      else input(field).removeAttribute("aria-invalid");
    }
    const formula = FORMULAS.includes($("n-formula").value) ? $("n-formula").value : "both";
    const results = estimate({ ...values, formula });
    $("results-empty").hidden = results.length > 0;
    $("results").replaceChildren(...results.map(([id, [low, high]]) => h("div", {}, h("dt", { text: t.results[id][0] }), h("dd", { id: `r-${id}` }, `${range(low, high, (v) => FORMAT[id](v, lang))} `, h("span", { class: "unit", text: t.results[id][1] })))));
  }
  function save() {
    if ($("remember").checked) ctx.store.set("numbers", formatNumbers(texts()));
    else ctx.store.remove("numbers");
  }

  $("number-form").addEventListener("submit", (event) => event.preventDefault());
  $("number-form").addEventListener("input", (event) => { if (event.target.id === "remember") return; update(); if ($("remember").checked) save(); });
  $("remember").addEventListener("change", save);
  $("n-clear").addEventListener("click", () => {
    for (const field of FIELDS) input(field).value = "";
    $("n-formula").value = "both";
    $("remember").checked = false;
    save();
    update();
    input("age").focus();
  });

  return {
    /** Fills the form from what the person asked the browser to remember. */
    restore(saved) {
      if (!saved) return;
      for (const field of FIELDS) input(field).value = saved[field];
      $("n-formula").value = saved.formula;
      $("remember").checked = true;
    },
    refresh() {
      const { t } = ctx;
      const chosen = $("n-formula").value || "both";
      $("n-formula").replaceChildren(...FORMULAS.map((id) => h("option", { value: id, text: t.formulas[id] })));
      $("n-formula").value = chosen;
      $("how-list").replaceChildren(...t.how.map((text) => h("li", { text })));
      const row = (head, cells) => h("tr", {}, h("th", { text: head, attrs: { scope: "row" } }), ...cells.map((text) => h("td", { text })));
      const table = (rows, ages, head) => [h("tr", {}, h("th", { text: t.ageCol, attrs: { scope: "col" } }), h("th", { text: head, attrs: { scope: "col" } })), ...rows.map(([, low, high], i) => row(ages[i], [`${low}–${high}`]))];
      $("age-table").replaceChildren(h("caption", { text: t.ageTable }), h("tbody", {}, ...table(PULSE, t.ages.pulse, t.pulseCol)), h("tbody", {}, ...table(BREATHS, t.ages.breaths, t.breathCol)));
      $("n-refs").replaceChildren(refs(VIEW_SOURCES.numbers, t));
      update();
    },
  };
}
