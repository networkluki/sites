// Scale landmarks in the depth column: silhouettes hung upside down from the surface,
// with a button at each tip that shows the height on hover or focus and opens the
// info box on click. Off by default; the choice is remembered.
import { depthToY } from "./depth.js";
import { LANDMARKS } from "./content.js";
import { LANDMARK_SHAPES, landmarkPath } from "./landmarks.js";
import { el, svgEl } from "./dom.js";

const LANE = 180; // px width of the drawing

export function heightText(t, landmark) {
  const value = `${t.fmt(landmark.height, landmark.digits ?? 0)} m`;
  return landmark.approx ? `≈ ${value}` : value;
}

// x of the deepest point of a silhouette, in px from the left of the lane
function tipX(id) {
  const shape = LANDMARK_SHAPES[id];
  const tip = shape.points.reduce((best, p) => (p[1] > best[1] ? p : best));
  return LANE / 2 + tip[0] * shape.halfWidth;
}

// deps: storage, onSelect(id)
export function createLandmarks(t, deps) {
  const layer = document.getElementById("landmarks");
  const button = document.getElementById("landmarks-toggle");
  const note = document.getElementById("landmarks-note");
  let on = deps.storage.get("landmarks") === "1";

  const height = Math.ceil(depthToY(Math.max(...LANDMARKS.map((l) => l.height))) + 4);
  const art = svgEl(
    "svg",
    { class: "landmark-art", width: LANE, height, viewBox: `0 0 ${LANE} ${height}`, "aria-hidden": "true", focusable: "false" },
    // Deepest (widest) first, so the narrower ones are drawn on top.
    [...LANDMARKS]
      .sort((a, b) => b.height - a.height)
      .map((l) => svgEl("path", { class: `landmark-shape lm-${l.id}`, d: landmarkPath(LANDMARK_SHAPES[l.id].points, l.height, LANDMARK_SHAPES[l.id].halfWidth, LANE / 2) })),
  );
  const tips = LANDMARKS.map((l) =>
    el(
      "button",
      {
        type: "button",
        className: `landmark-tip lm-${l.id}`,
        dataset: { landmark: l.id },
        style: { top: `${depthToY(l.height).toFixed(1)}px`, left: `${tipX(l.id).toFixed(1)}px` },
      },
      [el("span", { className: "landmark-dot", "aria-hidden": "true" }), el("span", { className: "landmark-label", "aria-hidden": "true" })],
    ),
  );
  layer.style.setProperty("height", `${height}px`);
  layer.replaceChildren(art, ...tips);

  layer.addEventListener("click", (event) => {
    const tip = event.target.closest(".landmark-tip");
    if (tip) deps.onSelect(tip.dataset.landmark);
  });
  button.addEventListener("click", () => {
    on = !on;
    deps.storage.set("landmarks", on ? "1" : "0");
    render();
  });

  function render() {
    // The visible label only shows on hover or focus, so the name is also set directly.
    tips.forEach((tip, i) => {
      const l = LANDMARKS[i];
      const label = t.ui().landmarkTip(t.tr(l.name), heightText(t, l));
      tip.querySelector(".landmark-label").textContent = label;
      tip.setAttribute("aria-label", label);
    });
    layer.hidden = !on;
    button.setAttribute("aria-pressed", String(on));
    note.textContent = on ? t.ui().landmarksNote : "";
    note.hidden = !on;
  }

  return { render };
}
