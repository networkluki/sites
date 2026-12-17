// "How we test": the pyramid, the CI card and the lessons.

import { CI, LAYERS, LESSONS, MAKE_TEST } from "./content.js";
import { copyText, h } from "./dom.js";

function commandRow(command) {
  const status = h("span", { className: "copy-status", "aria-live": "polite" });
  const button = h("button", { type: "button", className: "copy", "aria-label": `Copy command: ${command}`, text: "Copy" });
  button.addEventListener("click", async () => {
    const ok = await copyText(command);
    status.textContent = ok ? "Copied" : "Copy failed";
    window.setTimeout(() => {
      status.textContent = "";
    }, 2000);
  });
  return h("li", { className: "command" }, [h("code", { text: command }), button, status]);
}

export function initTesting() {
  const pyramid = document.getElementById("pyramid");
  const detail = document.getElementById("layer-detail");
  document.getElementById("make-test-runs").textContent = MAKE_TEST.runs;

  // The list is ordered from the top of the pyramid (fewest, slowest) down.
  const top = [...LAYERS].reverse();
  let current = LAYERS[0].id;

  function show(id) {
    current = id;
    const layer = LAYERS.find((l) => l.id === id);
    for (const button of pyramid.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", button.dataset.layer === id ? "true" : "false");
    }
    detail.replaceChildren(
      h("h3", { text: layer.name }),
      h("p", { className: "make" }, ["Shortcut: ", h("code", { text: layer.make })]),
      h("ul", { className: "commands", "aria-label": "Commands" }, layer.commands.map(commandRow)),
      h("h4", { text: "What it runs" }),
      h("p", { text: layer.runs }),
      h("h4", { text: "What it catches" }),
      h("p", { text: layer.catches }),
    );
  }

  pyramid.replaceChildren(...top.map((layer, i) =>
    h("li", { className: `layer layer-${i + 1}` }, [
      h("button", { type: "button", dataset: { layer: layer.id }, "aria-pressed": "false", "aria-controls": "layer-detail" }, [
        h("span", { className: "layer-name", text: layer.name }),
        h("span", { className: "layer-cmd", text: layer.make }),
      ]),
    ])));
  pyramid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-layer]");
    if (button) show(button.dataset.layer);
  });
  pyramid.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const buttons = [...pyramid.querySelectorAll("button")];
    const index = buttons.indexOf(document.activeElement);
    if (index === -1) return;
    event.preventDefault();
    const next = buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length];
    next.focus();
    show(next.dataset.layer);
  });
  show(current);

  document.getElementById("ci-card").replaceChildren(
    h("h3", {}, ["CI: ", h("code", { text: CI.file })]),
    h("p", { text: `Runs on ${CI.triggers}.` }),
    h("ol", { className: "jobs" }, CI.jobs.map((job) =>
      h("li", {}, [
        h("strong", { text: job.name }),
        job.needs ? h("span", { className: "muted", text: ` (after “${job.needs}”)` }) : null,
        job.note ? h("p", { className: "muted", text: job.note }) : null,
        h("ul", { className: "commands" }, job.commands.map(commandRow)),
      ]))),
    h("p", { text: CI.workers }),
  );

  document.getElementById("lessons").replaceChildren(...LESSONS.map((lesson) =>
    h("li", {}, [h("h4", { text: lesson.title }), h("p", { text: lesson.text })])));

  return { layers: LAYERS.length };
}
