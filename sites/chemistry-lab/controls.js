// Sliders, the same way in every scene.
import { h } from "./dom.js?v=40013b9cc0";
import { sliderValue } from "./settings.js?v=40013b9cc0";

export function slider(key, spec, value, onInput) {
  const input = h("input", { type: "range", id: `slider-${key}`, min: String(spec.min), max: String(spec.max), step: String(spec.step), attrs: { "data-slider": key } });
  input.value = String(value);
  input.addEventListener("input", () => {
    const next = sliderValue(spec, Number(input.value));
    if (next !== null) onInput(next);
  });
  return h("div", { class: "slider" }, h("label", { htmlFor: input.id, id: `label-${key}` }), input);
}
/** Writes the value next to a slider. */
export function showSlider(key, value, words) {
  const input = document.getElementById(`slider-${key}`);
  if (Number(input.value) !== value) input.value = String(value);
  input.setAttribute("aria-valuetext", words);
  document.getElementById(`label-${key}`).textContent = words;
}
export function button(id, label, action, kind = "btn") {
  const node = h("button", { type: "button", class: kind, id, text: label });
  node.addEventListener("click", action);
  return node;
}
