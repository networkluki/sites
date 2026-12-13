// Prompt builder: Universal Creation starter + pipeline stepper + constraints.

import { buildPrompt } from "./builder.js";
import { $, copyText, el } from "./dom.js";
import { PIPELINE } from "./library-data.js";

const humanize = (name) => name.replace(/-/g, " ");

export function createBuilder(ctx) {
  const form = $("builder-form");
  const starterSelect = $("b-starter");
  const slots = $("b-slots");
  const steps = $("b-steps");
  const output = $("b-output");
  const blanksNote = $("b-blanks");
  const fields = { audience: $("b-audience"), platform: $("b-platform"), tone: $("b-tone"), length: $("b-length") };
  const starters = ctx.catalogue.groups.find((g) => g.kind === "universal").items;
  let values = {};

  starterSelect.replaceChildren(...starters.map((item, i) => el("option", { value: String(i), text: item.title })));
  const fnLabel = $("b-function");

  steps.replaceChildren(
    ...PIPELINE.map((stage, i) =>
      el("li", { className: "step" }, [
        el("label", {}, [
          el("input", { type: "checkbox", value: stage, dataset: { stage } }),
          el("span", { className: "step-num", "aria-hidden": "true", text: String(i + 1) }),
          el("span", { className: "step-name", text: stage }),
        ]),
      ]),
    ),
  );

  function starter() {
    return starters[Number(starterSelect.value)] ?? starters[0];
  }

  function renderSlots() {
    const item = starter();
    fnLabel.replaceChildren(el("span", { className: "muted", text: "Function: " }), el("span", { lang: "sv", text: item.label }), el("span", { className: "muted", text: ` (${item.labelEn})` }));
    const kept = {};
    slots.replaceChildren(
      ...item.names.map((name) => {
        kept[name] = Object.hasOwn(values, name) ? values[name] : "";
        const input = el("input", { type: "text", maxlength: "300", autocomplete: "off", dataset: { name }, placeholder: humanize(name) });
        input.value = kept[name];
        return el("label", { className: "field" }, [el("span", {}, [`Fill in: `, el("span", { className: "starter-stem", text: item.text.replace(/\.\.\.$/, "…") })]), input]);
      }),
    );
    values = kept;
  }

  function current() {
    return buildPrompt({
      starter: starter(),
      values,
      stages: [...steps.querySelectorAll("input:checked")].map((i) => i.dataset.stage),
      audience: fields.audience.value,
      platform: fields.platform.value,
      tone: fields.tone.value,
      length: fields.length.value,
    });
  }

  function update() {
    const { text, blanks } = current();
    output.textContent = text;
    blanksNote.textContent = blanks ? `Fill in the blank to finish the first line (shown as [${starter().names[0]}]).` : "";
    for (const li of steps.children) li.classList.toggle("on", li.querySelector("input").checked);
  }

  starterSelect.addEventListener("change", () => {
    renderSlots();
    update();
  });
  slots.addEventListener("input", (event) => {
    const name = event.target.dataset?.name;
    if (name) values[name] = event.target.value;
    update();
  });
  form.addEventListener("input", (event) => {
    if (!slots.contains(event.target)) update();
  });
  form.addEventListener("change", update);
  $("b-all").addEventListener("click", () => {
    for (const box of steps.querySelectorAll("input")) box.checked = true;
    update();
  });
  $("b-none").addEventListener("click", () => {
    for (const box of steps.querySelectorAll("input")) box.checked = false;
    update();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    ctx.ops.addText(current().text, { focus: "first", message: "Inserted the assembled prompt as a paragraph." });
  });
  $("b-copy").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const ok = await copyText(current().text);
    button.textContent = ok ? "Copied" : "Copy failed";
    setTimeout(() => {
      button.textContent = "Copy prompt";
    }, 1500);
  });

  renderSlots();
  update();
}
