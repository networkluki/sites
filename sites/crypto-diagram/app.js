// Page wiring: diagram, step mode, node explanations, consensus switch,
// comparison table, sources and the two toy demos.
import { COMPARISON, COMPARISON_SOURCES, CONSENSUS, SOURCES, STEPS, nodeById, pick } from "./content.js";
import { createDiagram } from "./diagram.js";
import { createChainDemo, createMinerDemo } from "./demo.js";

const $ = (id) => document.getElementById(id);
const narrowQuery = window.matchMedia("(max-width: 640px)");

const state = {
  consensus: "pow",
  step: 0, // 0 = overview, 1..STEPS.length
  selected: null,
};

const ui = {
  prev: $("step-prev"),
  next: $("step-next"),
  reset: $("step-reset"),
  count: $("step-count"),
  stepTitle: $("step-title"),
  stepText: $("step-text"),
  infoTitle: $("info-title"),
  infoText: $("info-text"),
  infoSources: $("info-sources"),
  compareBody: $("compare-body"),
  compareTable: $("compare-table"),
};

function sourceItem(key) {
  const source = SOURCES[key];
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.href = source.url;
  a.textContent = source.title;
  a.rel = "noopener noreferrer";
  li.append(a);
  return li;
}

const diagram = createDiagram($("diagram-wrap"), { onSelect: select });

function select(id) {
  const node = nodeById(id);
  if (!node) return;
  state.selected = id;
  diagram.select(id);
  ui.infoTitle.textContent = pick(node, "label", state.consensus);
  ui.infoText.textContent = pick(node, "text", state.consensus);
  ui.infoSources.replaceChildren(...node.sources.map(sourceItem));
  document.body.dataset.selected = id;
}

function renderStep() {
  const total = STEPS.length;
  const step = state.step > 0 ? STEPS[state.step - 1] : null;
  diagram.setHighlight(step);
  ui.prev.disabled = state.step === 0;
  ui.next.disabled = state.step === total;
  ui.next.textContent = state.step === 0 ? "Start step by step" : "Next step";
  ui.count.textContent = step ? `Step ${state.step} of ${total}` : "Overview";
  ui.stepTitle.textContent = step ? pick(step, "title", state.consensus) : "Overview";
  ui.stepText.textContent = step
    ? pick(step, "text", state.consensus)
    : "Press Start step by step to walk through the diagram, or select any box to read what it does.";
  document.body.dataset.step = String(state.step);
}

function setStep(n) {
  state.step = Math.max(0, Math.min(STEPS.length, n));
  renderStep();
  // Show the explanation of the step's main node as well.
  const step = state.step > 0 ? STEPS[state.step - 1] : null;
  if (step) select(step.nodes[step.nodes.length > 2 ? 2 : step.nodes.length - 1]);
}

function setConsensus(value) {
  if (!CONSENSUS.includes(value)) return;
  state.consensus = value;
  document.body.dataset.consensus = value;
  diagram.setConsensus(value);
  renderStep();
  if (state.selected) select(state.selected);
  for (const cell of ui.compareTable.querySelectorAll("[data-col]")) cell.classList.toggle("current", cell.dataset.col === value);
}

function renderComparison() {
  const rows = COMPARISON.map((row) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = row.aspect;
    tr.append(th);
    for (const col of CONSENSUS) {
      const td = document.createElement("td");
      td.dataset.col = col;
      td.textContent = row[col];
      tr.append(td);
    }
    return tr;
  });
  ui.compareBody.replaceChildren(...rows);
  $("compare-sources").replaceChildren(...COMPARISON_SOURCES.map(sourceItem));
}

function renderSources() {
  $("sources-list").replaceChildren(...Object.keys(SOURCES).map(sourceItem));
}

function applyLayout() {
  diagram.setLayout(narrowQuery.matches ? "tall" : "wide");
  diagram.setHighlight(state.step > 0 ? STEPS[state.step - 1] : null);
  if (state.selected) diagram.select(state.selected);
}

ui.prev.addEventListener("click", () => setStep(state.step - 1));
ui.next.addEventListener("click", () => setStep(state.step + 1));
ui.reset.addEventListener("click", () => setStep(0));
for (const input of document.querySelectorAll('input[name="consensus"]')) {
  input.addEventListener("change", () => input.checked && setConsensus(input.value));
}
narrowQuery.addEventListener("change", applyLayout);

diagram.render();
applyLayout();
renderComparison();
renderSources();
setConsensus("pow");
renderStep();
createMinerDemo();
createChainDemo().then(() => {
  document.body.dataset.ready = "true";
});

