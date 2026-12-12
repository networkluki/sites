// Depth rail: a slim gauge of the whole 0–10,935 m column at true scale, with the
// reader's position and buttons that jump to key markers. On phones it is hidden behind
// its toggle button; on wider screens the toggle only expands the labels.
import { ZONES } from "./depth.js";
import { MARKERS } from "./content.js";
import { railFraction } from "./lab.js";
import { el } from "./dom.js";

const PHONE = window.matchMedia("(max-width: 760px)");

export function createRail(t) {
  const rail = document.getElementById("rail");
  const toggle = document.getElementById("rail-toggle");
  const zones = document.getElementById("rail-zones");
  const marks = document.getElementById("rail-marks");
  const youLabel = document.getElementById("rail-you-label");
  const items = MARKERS.filter((m) => m.rail).sort((a, b) => a.depth - b.depth);
  let passed = -1;
  let lastLabel = "";

  zones.replaceChildren(
    ...ZONES.map((z) =>
      el("span", {
        className: `rail-zone zone-${z.id}`,
        style: { "--from": railFraction(z.from).toFixed(4), "--to": (z.to === Infinity ? 1 : railFraction(z.to)).toFixed(4) },
      }),
    ),
  );

  function setExpanded(expanded) {
    rail.dataset.expanded = String(expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
  }

  function render() {
    marks.replaceChildren(
      ...items.map((m) =>
        el("li", { className: "rail-item", style: { "--pos": railFraction(m.depth).toFixed(4) } }, [
          el("button", { type: "button", className: "rail-mark", dataset: { depth: m.depth } }, [
            el("span", { className: "rail-dot", "aria-hidden": "true" }),
            el("span", { className: "rail-label", text: `${t.tr(m.rail)} · ${t.metres(m.depth)}` }),
          ]),
        ]),
      ),
    );
    passed = -1;
    lastLabel = "";
  }

  toggle.addEventListener("click", () => setExpanded(rail.dataset.expanded !== "true"));
  marks.addEventListener("click", (event) => {
    const button = event.target.closest(".rail-mark");
    if (!button) return;
    t.jump(Number(button.dataset.depth));
    // On a phone the open panel covers the page: close it so the reader sees where they landed.
    if (PHONE.matches) setExpanded(false);
  });
  rail.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && rail.dataset.expanded === "true") {
      event.stopPropagation();
      setExpanded(false);
      toggle.focus();
    }
  });

  // Called from the scroll frame: writes only, no layout reads.
  function update(depth) {
    rail.style.setProperty("--rail-pos", railFraction(depth).toFixed(4));
    const label = t.ui().railYou(t.metres(Math.round(depth)));
    if (label !== lastLabel) {
      youLabel.textContent = label;
      lastLabel = label;
    }
    let index = -1;
    items.forEach((m, i) => {
      if (depth >= m.depth - 0.5) index = i;
    });
    if (index !== passed) {
      [...marks.children].forEach((li, i) => li.classList.toggle("passed", i <= index));
      passed = index;
    }
  }

  return { render, update, setExpanded };
}
